// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { ALT_VLM_LOG, ALT_VLM_LOG_PREVIOUS, openVlmLog } from "@/lib/alt-text-vlm-log";
import { altWorkerLogDir } from "@/lib/alt-text-launchd";

let tmp: string;
let dir: string;

function writeRun(text: string) {
  const fd = openVlmLog(dir);
  try {
    fs.writeSync(fd, text);
  } finally {
    fs.closeSync(fd);
  }
}

beforeEach(() => {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), "alt-vlm-log-"));
  dir = path.join(tmp, "Logs", "hudsonfam-alt-worker");
});

afterEach(() => {
  fs.rmSync(tmp, { recursive: true, force: true });
});

describe("altWorkerLogDir", () => {
  it("is the per-user worker log directory, not tmpdir", () => {
    expect(altWorkerLogDir("/Users/x")).toBe("/Users/x/Library/Logs/hudsonfam-alt-worker");
  });
});

describe("openVlmLog", () => {
  it("creates the directory and an owner-only log", () => {
    writeRun("run 1\n");
    expect(fs.readFileSync(path.join(dir, ALT_VLM_LOG), "utf8")).toBe("run 1\n");
    expect(fs.statSync(path.join(dir, ALT_VLM_LOG)).mode & 0o777).toBe(0o600);
  });

  it("keeps only the current and the previous run", () => {
    writeRun("run 1\n");
    writeRun("run 2\n");
    writeRun("run 3\n");
    expect(fs.readFileSync(path.join(dir, ALT_VLM_LOG), "utf8")).toBe("run 3\n");
    expect(fs.readFileSync(path.join(dir, ALT_VLM_LOG_PREVIOUS), "utf8")).toBe("run 2\n");
    expect(fs.readdirSync(dir).sort()).toEqual([ALT_VLM_LOG_PREVIOUS, ALT_VLM_LOG].sort());
  });

  it("never writes through a symlink planted at the log path", () => {
    fs.mkdirSync(dir, { recursive: true });
    const target = path.join(tmp, "victim.txt");
    fs.writeFileSync(target, "untouched\n");
    fs.symlinkSync(target, path.join(dir, ALT_VLM_LOG));
    writeRun("model output\n");
    writeRun("model output 2\n");
    expect(fs.readFileSync(target, "utf8")).toBe("untouched\n");
    expect(fs.lstatSync(path.join(dir, ALT_VLM_LOG)).isSymbolicLink()).toBe(false);
    expect(fs.readFileSync(path.join(dir, ALT_VLM_LOG), "utf8")).toBe("model output 2\n");
  });
});
