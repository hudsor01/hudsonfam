// QUAL-09 (D-15): the launchd LaunchAgent for the alt-text worker is generated
// from code so the interval, label and paths cannot drift from the app config.
// Pure string building: nothing here touches launchd. 49-23 installs the output
// after `plutil -lint`. Only absolute paths are accepted and every value is
// XML-escaped, so a path cannot inject plist keys. launchd runs
// `/bin/sh <workerDir>/scripts/alt-worker-run.sh <bun> <envFile>`: the wrapper
// fast-forwards the clone to origin/main (Safe Chain install on a lockfile
// change, fail closed) and then execs the worker. PATH keeps /usr/bin for git.

import { ALT_WORKER_INTERVAL_MINUTES } from "@/lib/alt-text-config";

export const ALT_WORKER_LABEL = "com.thehudsonfam.alt-text-worker";

/** Per-user log directory: the plist's stdout/stderr and the worker's vlm.log. */
export function altWorkerLogDir(home: string): string {
  return `${home}/Library/Logs/hudsonfam-alt-worker`;
}

export type AltWorkerPlistOptions = {
  bunPath: string;
  workerDir: string;
  envFile: string;
  home: string;
  logDir: string;
};

const SYSTEM_PATH = "/usr/bin:/bin:/usr/sbin:/sbin";

function esc(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function dirOf(path: string): string {
  const i = path.lastIndexOf("/");
  return i <= 0 ? "/" : path.slice(0, i);
}

const str = (v: string) => `<string>${esc(v)}</string>`;
const key = (k: string) => `<key>${k}</key>`;

export function renderAltWorkerPlist(opts: AltWorkerPlistOptions): string {
  for (const p of [opts.bunPath, opts.workerDir, opts.envFile, opts.home, opts.logDir]) {
    if (!p.startsWith("/")) throw new Error("ABSOLUTE_PATH_REQUIRED");
  }
  const path = `${dirOf(opts.bunPath)}:${SYSTEM_PATH}`;
  const args = [
    "/bin/sh",
    `${opts.workerDir}/scripts/alt-worker-run.sh`,
    opts.bunPath,
    opts.envFile,
  ];

  return [
    `<?xml version="1.0" encoding="UTF-8"?>`,
    `<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">`,
    `<plist version="1.0">`,
    `<dict>`,
    `  ${key("Label")}${str(ALT_WORKER_LABEL)}`,
    `  ${key("ProgramArguments")}`,
    `  <array>`,
    ...args.map((a) => `    ${str(a)}`),
    `  </array>`,
    `  ${key("WorkingDirectory")}${str(opts.workerDir)}`,
    `  ${key("EnvironmentVariables")}`,
    `  <dict>`,
    `    ${key("HOME")}${str(opts.home)}`,
    `    ${key("PATH")}${str(path)}`,
    `  </dict>`,
    `  ${key("StartInterval")}<integer>${ALT_WORKER_INTERVAL_MINUTES * 60}</integer>`,
    `  ${key("RunAtLoad")}<false/>`,
    `  ${key("ProcessType")}${str("Interactive")}`,
    `  ${key("StandardOutPath")}${str(`${opts.logDir}/worker.log`)}`,
    `  ${key("StandardErrorPath")}${str(`${opts.logDir}/worker.err.log`)}`,
    `  ${key("LowPriorityIO")}<false/>`,
    `  ${key("Nice")}<integer>0</integer>`,
    `</dict>`,
    `</plist>`,
    ``,
  ].join("\n");
}
