// QUAL-09 (D-14): lifecycle of the local mlx-vlm vision server. It binds only
// to loopback (mlx-vlm defaults to every interface, so the host flag is always
// passed) and lives for one worker run: mlx-vlm 0.8.5 has no idle unload, so
// the worker owns its lifetime. The general-chat job is a different process
// and is never touched. All IO (spawn, port probe, fetch, clock) is injected,
// so nothing here starts a real process; logs carry codes and milliseconds only.

export const ALT_VLM_HOST = "127.0.0.1";
export const ALT_VLM_PORT = 8082;
export const ALT_VLM_BASE_URL = `http://${ALT_VLM_HOST}:${ALT_VLM_PORT}`;
export const ALT_VLM_MODEL = "mlx-community/Qwen3.6-35B-A3B-4bit";
export const ALT_VLM_VENV_DIR = "mlx-vlm-venv";
export const ALT_VLM_READY_TIMEOUT_MS = 300_000;
export const ALT_VLM_POLL_MS = 2_000;
export const ALT_VLM_STOP_GRACE_MS = 10_000;
export const ALT_REQUEST_TIMEOUT_MS = 120_000;

const HEALTH_TIMEOUT_MS = 5_000;

export type AltServerErrorCode = "PORT_BUSY" | "EXITED" | "READY_TIMEOUT" | "VLM_NOT_INSTALLED";

export class AltServerError extends Error {
  readonly code: AltServerErrorCode;
  constructor(code: AltServerErrorCode) {
    super(code);
    this.name = "AltServerError";
    this.code = code;
  }
}

export type ChildHandle = {
  kill(signal: "SIGTERM" | "SIGKILL"): void;
  exited: Promise<number | null>;
};

/** The slice of a Node `ChildProcess` that `childHandle` uses. */
export type SpawnedChild = {
  kill(signal: "SIGTERM" | "SIGKILL"): unknown;
  once(event: "exit" | "error", listener: (arg: unknown) => void): unknown;
};

/**
 * Wraps a spawned child. `'error'` (EACCES, ENOEXEC, EMFILE) is handled and
 * settles `exited` like an exit, because Node may not emit `'exit'` after it.
 */
export function childHandle(child: SpawnedChild): ChildHandle {
  return {
    kill: (signal) => {
      child.kill(signal);
    },
    exited: new Promise((resolve) => {
      child.once("exit", (code) => resolve(typeof code === "number" ? code : null));
      child.once("error", () => resolve(null));
    }),
  };
}

export type ServerDeps = {
  spawn(cmd: string, args: string[], env: Record<string, string>): ChildHandle;
  probePort(host: string, port: number): Promise<boolean>;
  fetch: typeof fetch;
  sleep(ms: number): Promise<void>;
  now(): number;
  log(line: string): void;
};

/** A ready server. `isAlive` turns false once the child has exited. */
export type VisionServer = {
  readyMs: number;
  stop(): Promise<void>;
  isAlive(): boolean;
};

export function vlmServerArgs(): string[] {
  return [
    "-m",
    "mlx_vlm.server",
    "--model",
    ALT_VLM_MODEL,
    "--host",
    ALT_VLM_HOST,
    "--port",
    String(ALT_VLM_PORT),
  ];
}

/** Child env: four non-secret keys, so no database or storage credential reaches Python. */
export function vlmServerEnv(home: string, path: string): Record<string, string> {
  return {
    HOME: home,
    PATH: path,
    HF_HUB_CACHE: `${home}/.cache/huggingface/hub`,
    HF_HUB_OFFLINE: "1",
  };
}

export function vlmPythonPath(home: string): string {
  return `${home}/${ALT_VLM_VENV_DIR}/bin/python`;
}

export async function startVisionServer(
  deps: ServerDeps,
  opts: {
    python: string;
    home: string;
    path: string;
    /** Called right after spawn, so a signal during model load can stop the child. */
    onSpawned?: (stop: () => Promise<void>) => void;
  },
): Promise<VisionServer> {
  if (await deps.probePort(ALT_VLM_HOST, ALT_VLM_PORT)) {
    deps.log("vlm port busy");
    throw new AltServerError("PORT_BUSY");
  }

  let child: ChildHandle;
  try {
    child = deps.spawn(opts.python, vlmServerArgs(), vlmServerEnv(opts.home, opts.path));
  } catch {
    deps.log("vlm spawn failed");
    throw new AltServerError("VLM_NOT_INSTALLED");
  }

  let hasExited = false;
  const exitedP = child.exited.then(() => {
    hasExited = true;
  });

  let stopping: Promise<void> | null = null;
  const stop = (): Promise<void> => {
    if (stopping) return stopping;
    stopping = (async () => {
      if (hasExited) return;
      child.kill("SIGTERM");
      await Promise.race([exitedP, deps.sleep(ALT_VLM_STOP_GRACE_MS)]);
      if (!hasExited) {
        deps.log("vlm stop escalated");
        child.kill("SIGKILL");
        // Bounded: a child whose exit is never reported must not hang the run.
        await Promise.race([exitedP, deps.sleep(ALT_VLM_STOP_GRACE_MS)]);
        if (!hasExited) deps.log("vlm exit not observed");
      }
    })();
    return stopping;
  };
  opts.onSpawned?.(stop);

  const startedAt = deps.now();
  for (;;) {
    if (hasExited) {
      deps.log("vlm exited before ready");
      throw new AltServerError("EXITED");
    }
    if (deps.now() - startedAt >= ALT_VLM_READY_TIMEOUT_MS) {
      await stop();
      deps.log("vlm ready timeout");
      throw new AltServerError("READY_TIMEOUT");
    }
    try {
      const res = await deps.fetch(`${ALT_VLM_BASE_URL}/health`, {
        signal: AbortSignal.timeout(HEALTH_TIMEOUT_MS),
      });
      const body = (await res.json()) as { model_ready?: unknown };
      if (body.model_ready === true) {
        const readyMs = deps.now() - startedAt;
        deps.log(`vlm ready ${readyMs}ms`);
        return { readyMs, stop, isAlive: () => !hasExited };
      }
    } catch {
      // Not listening yet or a transient error: keep polling.
    }
    await Promise.race([deps.sleep(ALT_VLM_POLL_MS), exitedP]);
  }
}
