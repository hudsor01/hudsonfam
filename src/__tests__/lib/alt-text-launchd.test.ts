import { describe, expect, it } from "vitest";
import { ALT_WORKER_LABEL, renderAltWorkerPlist } from "@/lib/alt-text-launchd";
import { ALT_WORKER_INTERVAL_MINUTES } from "@/lib/alt-text-config";

const OPTS = {
  bunPath: "/opt/bun/bin/bun",
  workerDir: "/Users/x/Developer/hudsonfam-worker",
  envFile: "/Users/x/Developer/hudsonfam/.env.local",
  home: "/Users/x",
  logDir: "/Users/x/Library/Logs/hudsonfam-alt-worker",
};

/** Flatten a plist dict into key -> element for the top-level dict. */
function topLevel(xml: string): Map<string, Element> {
  const doc = new DOMParser().parseFromString(xml, "application/xml");
  expect(doc.getElementsByTagName("parsererror").length).toBe(0);
  const dict = doc.getElementsByTagName("plist")[0].getElementsByTagName("dict")[0];
  const map = new Map<string, Element>();
  const kids = Array.from(dict.children);
  for (let i = 0; i < kids.length; i += 2) {
    map.set(kids[i].textContent ?? "", kids[i + 1]);
  }
  return map;
}

describe("renderAltWorkerPlist", () => {
  const xml = renderAltWorkerPlist(OPTS);
  const top = topLevel(xml);

  it("uses the fixed label", () => {
    expect(ALT_WORKER_LABEL).toBe("com.thehudsonfam.alt-text-worker");
    expect(top.get("Label")?.textContent).toBe(ALT_WORKER_LABEL);
  });

  it("runs the self-updating wrapper with bun and the env file", () => {
    const args = Array.from(top.get("ProgramArguments")!.children).map((e) => e.textContent);
    expect(args).toEqual([
      "/bin/sh",
      `${OPTS.workerDir}/scripts/alt-worker-run.sh`,
      OPTS.bunPath,
      OPTS.envFile,
    ]);
  });

  it("sets the working directory and log paths", () => {
    expect(top.get("WorkingDirectory")?.textContent).toBe(OPTS.workerDir);
    expect(top.get("StandardOutPath")?.textContent).toBe(`${OPTS.logDir}/worker.log`);
    expect(top.get("StandardErrorPath")?.textContent).toBe(`${OPTS.logDir}/worker.err.log`);
  });

  it("derives StartInterval from the shared interval", () => {
    const el = top.get("StartInterval")!;
    expect(el.tagName).toBe("integer");
    expect(Number(el.textContent)).toBe(ALT_WORKER_INTERVAL_MINUTES * 60);
    expect(Number(el.textContent)).toBe(900);
  });

  it("does not run at load and is Interactive", () => {
    expect(top.get("RunAtLoad")?.tagName).toBe("false");
    expect(top.get("ProcessType")?.textContent).toBe("Interactive");
  });

  it("passes only HOME and PATH", () => {
    const env = top.get("EnvironmentVariables")!;
    const kids = Array.from(env.children).map((e) => e.textContent);
    expect(kids).toEqual([
      "HOME",
      OPTS.home,
      "PATH",
      "/opt/bun/bin:/usr/bin:/bin:/usr/sbin:/sbin",
    ]);
  });

  it("never keeps alive, binds all interfaces or names the chat port", () => {
    expect(xml).not.toContain("KeepAlive");
    expect(xml).not.toContain("0.0.0.0");
    expect(xml).not.toContain("8081");
  });

  it("rejects non-absolute paths", () => {
    for (const key of ["bunPath", "workerDir", "envFile", "home", "logDir"] as const) {
      expect(() => renderAltWorkerPlist({ ...OPTS, [key]: "relative/path" })).toThrow(
        "ABSOLUTE_PATH_REQUIRED",
      );
    }
  });

  it("escapes XML special characters", () => {
    const out = renderAltWorkerPlist({ ...OPTS, workerDir: "/Users/x/a&b<c>d" });
    expect(out).toContain("/Users/x/a&amp;b&lt;c&gt;d");
    expect(topLevel(out).get("WorkingDirectory")?.textContent).toBe("/Users/x/a&b<c>d");
  });
});
