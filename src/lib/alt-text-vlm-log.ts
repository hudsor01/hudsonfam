// QUAL-09 (D-14): the vision server's output log, for the alt-text worker
// script only. It lives in the per-user worker log directory (never the shared
// /tmp that `os.tmpdir()` falls back to under launchd) and is bounded to two
// runs: each run rotates the previous log to vlm.previous.log and creates a
// fresh vlm.log. The open refuses anything already at the path, symlinks
// included, so a planted link can never redirect the model's output.
import { constants, mkdirSync, openSync, renameSync } from "node:fs";

export const ALT_VLM_LOG = "vlm.log";
export const ALT_VLM_LOG_PREVIOUS = "vlm.previous.log";

/** Rotates and opens `<dir>/vlm.log` for writing; returns the fd (caller closes it). */
export function openVlmLog(dir: string): number {
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const file = `${dir}/${ALT_VLM_LOG}`;
  try {
    // rename moves a symlink itself, never its target.
    renameSync(file, `${dir}/${ALT_VLM_LOG_PREVIOUS}`);
  } catch (err) {
    if ((err as { code?: unknown }).code !== "ENOENT") throw err;
  }
  return openSync(
    file,
    constants.O_WRONLY | constants.O_CREAT | constants.O_EXCL | constants.O_NOFOLLOW,
    0o600,
  );
}
