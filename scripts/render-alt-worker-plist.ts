/**
 * Phase 49 (D-15) — print the alt-text worker LaunchAgent plist to stdout.
 *
 * Used by 49-23 to install the job. Writes nothing and never calls launchctl.
 *
 * Usage: bun run alt:plist -- --worker-dir <abs> --env-file <abs> [--bun <abs>] [--log-dir <abs>]
 *
 * The `--` is needed: bun would otherwise take --env-file as its own flag.
 *
 * Defaults: --bun = the running Bun binary, --log-dir = $HOME/Library/Logs/hudsonfam-alt-worker.
 */

import { renderAltWorkerPlist } from "../src/lib/alt-text-launchd";

const USAGE =
  "Usage: bun run alt:plist -- --worker-dir <abs> --env-file <abs> [--bun <abs>] [--log-dir <abs>]";
const FLAGS = new Set(["--bun", "--worker-dir", "--env-file", "--log-dir"]);

function parseFlags(argv: string[]): Map<string, string> | null {
  const out = new Map<string, string>();
  for (let i = 0; i < argv.length; i += 2) {
    const name = argv[i];
    const value = argv[i + 1];
    if (!FLAGS.has(name) || value === undefined || value.startsWith("--")) return null;
    out.set(name, value);
  }
  return out;
}

function main() {
  const flags = parseFlags(process.argv.slice(2));
  const home = process.env.HOME ?? "";
  const workerDir = flags?.get("--worker-dir");
  const envFile = flags?.get("--env-file");
  if (!flags || !workerDir || !envFile) {
    console.error(USAGE);
    process.exit(1);
  }
  try {
    process.stdout.write(
      renderAltWorkerPlist({
        bunPath: flags.get("--bun") ?? process.execPath,
        workerDir,
        envFile,
        home,
        logDir: flags.get("--log-dir") ?? `${home}/Library/Logs/hudsonfam-alt-worker`,
      }),
    );
  } catch (err) {
    console.error(err instanceof Error ? err.message : "RENDER_FAILED");
    process.exit(1);
  }
}

main();
