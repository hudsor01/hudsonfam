// @vitest-environment node
import { describe, it, expect, vi } from "vitest";
import { EventEmitter } from "node:events";
import {
  ALT_VLM_HOST,
  ALT_VLM_PORT,
  ALT_VLM_BASE_URL,
  ALT_VLM_MODEL,
  ALT_VLM_VENV_DIR,
  ALT_VLM_READY_TIMEOUT_MS,
  ALT_VLM_POLL_MS,
  ALT_VLM_STOP_GRACE_MS,
  ALT_REQUEST_TIMEOUT_MS,
  AltServerError,
  childHandle,
  vlmServerArgs,
  vlmServerEnv,
  vlmPythonPath,
  startVisionServer,
  type ServerDeps,
} from "@/lib/alt-text-server";
import { errorCode } from "@/lib/error-summary";

type Signal = "SIGTERM" | "SIGKILL";

function makeDeps(
  opts: {
    portBusy?: boolean;
    health?: (call: number) => unknown;
    fetchThrowsFirst?: boolean;
    exitOnTerm?: boolean;
    exitOnKill?: boolean;
    spawnThrows?: boolean;
  } = {},
) {
  let clock = 0;
  let resolveExit: (code: number | null) => void = () => {};
  const exited = new Promise<number | null>((r) => {
    resolveExit = r;
  });
  const events = {
    spawns: [] as { cmd: string; args: string[]; env: Record<string, string> }[],
    signals: [] as Signal[],
    fetchUrls: [] as string[],
    logs: [] as string[],
    exit: (code: number | null) => resolveExit(code),
  };
  let calls = 0;
  const fetchFn = vi.fn(async (url: string | URL | Request) => {
    events.fetchUrls.push(String(url));
    calls += 1;
    if (opts.fetchThrowsFirst && calls === 1) throw new Error("ECONNREFUSED");
    const body = opts.health ? opts.health(calls) : { model_ready: true };
    return new Response(JSON.stringify(body));
  });
  const deps: ServerDeps = {
    spawn(cmd, args, env) {
      if (opts.spawnThrows) throw Object.assign(new Error("nope"), { code: "ENOENT" });
      events.spawns.push({ cmd, args, env });
      return {
        kill(signal) {
          events.signals.push(signal);
          if (signal === "SIGTERM" && opts.exitOnTerm) resolveExit(143);
          if (signal === "SIGKILL" && opts.exitOnKill !== false) resolveExit(137);
        },
        exited,
      };
    },
    probePort: async () => opts.portBusy ?? false,
    fetch: fetchFn as unknown as typeof fetch,
    sleep: async (ms) => {
      clock += ms;
    },
    now: () => clock,
    log: (line) => events.logs.push(line),
  };
  return { deps, events, fetchFn };
}

const start = { python: "/h/mlx-vlm-venv/bin/python", home: "/h", path: "/usr/bin:/bin" };

describe("constants and builders", () => {
  it("pins the loopback host, port, model and timings", () => {
    expect(ALT_VLM_HOST).toBe("127.0.0.1");
    expect(ALT_VLM_PORT).toBe(8082);
    expect(ALT_VLM_BASE_URL).toBe("http://127.0.0.1:8082");
    expect(ALT_VLM_MODEL).toBe("mlx-community/Qwen3.6-35B-A3B-4bit");
    expect(ALT_VLM_VENV_DIR).toBe("mlx-vlm-venv");
    expect(ALT_VLM_READY_TIMEOUT_MS).toBe(300_000);
    expect(ALT_VLM_POLL_MS).toBe(2_000);
    expect(ALT_VLM_STOP_GRACE_MS).toBe(10_000);
    expect(ALT_REQUEST_TIMEOUT_MS).toBe(120_000);
  });

  it("vlmServerArgs binds loopback only and has no extra flags", () => {
    const args = vlmServerArgs();
    expect(args).toEqual([
      "-m",
      "mlx_vlm.server",
      "--model",
      ALT_VLM_MODEL,
      "--host",
      "127.0.0.1",
      "--port",
      "8082",
    ]);
    for (const bad of ["0.0.0.0", "--api-key", "--draft-model", "--enable-thinking"]) {
      expect(args).not.toContain(bad);
    }
  });

  it("vlmServerEnv carries exactly four non-secret keys", () => {
    const env = vlmServerEnv("/h", "/usr/bin:/bin");
    expect(Object.keys(env).sort()).toEqual(["HF_HUB_CACHE", "HF_HUB_OFFLINE", "HOME", "PATH"]);
    expect(env).toEqual({
      HOME: "/h",
      PATH: "/usr/bin:/bin",
      HF_HUB_CACHE: "/h/.cache/huggingface/hub",
      HF_HUB_OFFLINE: "1",
    });
  });

  it("vlmPythonPath points into the venv", () => {
    expect(vlmPythonPath("/h")).toBe("/h/mlx-vlm-venv/bin/python");
  });
});

describe("startVisionServer", () => {
  it("refuses a busy port and never spawns", async () => {
    const { deps, events } = makeDeps({ portBusy: true });
    await expect(startVisionServer(deps, start)).rejects.toMatchObject({ code: "PORT_BUSY" });
    expect(events.spawns).toHaveLength(0);
  });

  it("reports PORT_BUSY as a log-safe code", async () => {
    const { deps } = makeDeps({ portBusy: true });
    const err = await startVisionServer(deps, start).catch((e) => e);
    expect(err).toBeInstanceOf(AltServerError);
    expect(errorCode(err)).toBe("PORT_BUSY");
  });

  it("waits for model_ready, polling /health, and spawns once with the right env", async () => {
    const { deps, events } = makeDeps({
      health: (n) => ({ model_ready: n >= 3, model_load_progress: 0.5 }),
    });
    const handle = await startVisionServer(deps, start);
    expect(handle.readyMs).toBe(ALT_VLM_POLL_MS * 2);
    expect(events.fetchUrls).toEqual([
      `${ALT_VLM_BASE_URL}/health`,
      `${ALT_VLM_BASE_URL}/health`,
      `${ALT_VLM_BASE_URL}/health`,
    ]);
    expect(events.spawns).toEqual([
      {
        cmd: start.python,
        args: vlmServerArgs(),
        env: vlmServerEnv(start.home, start.path),
      },
    ]);
  });

  it("retries fetch errors while polling", async () => {
    const { deps } = makeDeps({ fetchThrowsFirst: true });
    const handle = await startVisionServer(deps, start);
    expect(handle.readyMs).toBe(ALT_VLM_POLL_MS);
  });

  it("throws EXITED when the child exits before ready", async () => {
    const { deps, events } = makeDeps({ health: () => ({ model_ready: false }) });
    const pending = startVisionServer(deps, start);
    events.exit(1);
    await expect(pending).rejects.toMatchObject({ code: "EXITED" });
  });

  it("kills the child and throws READY_TIMEOUT when ready never comes", async () => {
    const { deps, events } = makeDeps({ health: () => ({ model_ready: false }) });
    await expect(startVisionServer(deps, start)).rejects.toMatchObject({ code: "READY_TIMEOUT" });
    expect(events.signals[0]).toBe("SIGTERM");
  });

  it("throws VLM_NOT_INSTALLED when the interpreter cannot be spawned", async () => {
    const { deps } = makeDeps({ spawnThrows: true });
    await expect(startVisionServer(deps, start)).rejects.toMatchObject({
      code: "VLM_NOT_INSTALLED",
    });
  });

  it("isAlive() is true while the child runs and false once it exits", async () => {
    const { deps, events } = makeDeps();
    const handle = await startVisionServer(deps, start);
    expect(handle.isAlive()).toBe(true);
    events.exit(1);
    await Promise.resolve();
    await Promise.resolve();
    expect(handle.isAlive()).toBe(false);
  });

  it("stop() sends SIGTERM only when the child exits within the grace period", async () => {
    const { deps, events } = makeDeps({ exitOnTerm: true });
    const handle = await startVisionServer(deps, start);
    await handle.stop();
    expect(events.signals).toEqual(["SIGTERM"]);
  });

  it("stop() escalates to SIGKILL after the grace period and is idempotent", async () => {
    const { deps, events } = makeDeps({ exitOnTerm: false });
    const handle = await startVisionServer(deps, start);
    await handle.stop();
    expect(events.signals).toEqual(["SIGTERM", "SIGKILL"]);
    await handle.stop();
    expect(events.signals).toEqual(["SIGTERM", "SIGKILL"]);
  });

  it("stop() returns even when the exit after SIGKILL is never reported", async () => {
    const { deps, events } = makeDeps({ exitOnTerm: false, exitOnKill: false });
    const handle = await startVisionServer(deps, start);
    await handle.stop();
    expect(events.signals).toEqual(["SIGTERM", "SIGKILL"]);
    expect(events.logs).toContain("vlm exit not observed");
  });

  it("hands stop to onSpawned before the model is ready, so a signal can stop the child", async () => {
    const { deps, events } = makeDeps({ health: () => ({ model_ready: false }), exitOnTerm: true });
    let resolveSpawned: (stop: () => Promise<void>) => void = () => {};
    const spawned = new Promise<() => Promise<void>>((r) => {
      resolveSpawned = r;
    });
    const pending = startVisionServer(deps, { ...start, onSpawned: (stop) => resolveSpawned(stop) });
    const earlyStop = await spawned;
    expect(events.spawns).toHaveLength(1);
    expect(events.signals).toEqual([]);
    await earlyStop();
    expect(events.signals).toEqual(["SIGTERM"]);
    await expect(pending).rejects.toMatchObject({ code: "EXITED" });
  });

  it("does not call onSpawned when the port is busy", async () => {
    const { deps } = makeDeps({ portBusy: true });
    const onSpawned = vi.fn();
    await expect(startVisionServer(deps, { ...start, onSpawned })).rejects.toMatchObject({
      code: "PORT_BUSY",
    });
    expect(onSpawned).not.toHaveBeenCalled();
  });

  it("logs codes and milliseconds only", async () => {
    const { deps, events } = makeDeps();
    await startVisionServer(deps, start);
    for (const line of events.logs) {
      expect(line).not.toMatch(/\/h\b|127\.0\.0\.1|HOME|PATH/);
    }
  });
});

describe("childHandle", () => {
  function fakeChild() {
    const emitter = new EventEmitter();
    const kills: string[] = [];
    const child = Object.assign(emitter, {
      kill: (signal: "SIGTERM" | "SIGKILL") => {
        kills.push(signal);
        return true;
      },
    });
    return { child, kills };
  }

  it("resolves exited with the exit code", async () => {
    const { child } = fakeChild();
    const handle = childHandle(child);
    child.emit("exit", 3, null);
    await expect(handle.exited).resolves.toBe(3);
  });

  it("resolves exited with null on a signal exit", async () => {
    const { child } = fakeChild();
    const handle = childHandle(child);
    child.emit("exit", null, "SIGKILL");
    await expect(handle.exited).resolves.toBeNull();
  });

  it("handles a spawn 'error' (no uncaught throw) and settles exited without an exit event", async () => {
    const { child } = fakeChild();
    const handle = childHandle(child);
    expect(() => child.emit("error", Object.assign(new Error("spawn EACCES"), { code: "EACCES" }))).not.toThrow();
    await expect(handle.exited).resolves.toBeNull();
  });

  it("forwards kill signals", () => {
    const { child, kills } = fakeChild();
    childHandle(child).kill("SIGTERM");
    expect(kills).toEqual(["SIGTERM"]);
  });
});
