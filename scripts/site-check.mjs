// Second half of the daily production check (.github/workflows/hydration.yml):
// the security certificates of both addresses, and whether the daily trash
// cleanup still runs. Run with Node: `node scripts/site-check.mjs`. When
// SITE_REPORT is set, a `{ failures }` JSON file is written there for the alert
// step. Exits 1 on failure. The alert issue is public, so failures are fixed
// phrases only.
import fs from "node:fs";
import tls from "node:tls";
import { pathToFileURL } from "node:url";

export const CERT_HOSTS = ["thehudsonfam.com", "www.thehudsonfam.com"];
// Vercel renews well before this, so reaching it means renewal is stuck.
export const CERT_MIN_DAYS = 14;
const CLEANUP_URL = "https://www.thehudsonfam.com/api/health/trash-cleanup";
const TIMEOUT_MS = 15000;
const RETRY_WAIT_MS = 10000;
const DAY_MS = 24 * 60 * 60 * 1000;

const INVALID_CERT = /^(CERT_|ERR_TLS_CERT|DEPTH_ZERO|SELF_SIGNED|UNABLE_TO_)/;

/** Connects like a browser: an expired or mismatched certificate is an error. */
function readCertificate(host) {
  return new Promise((resolve) => {
    const socket = tls.connect({ host, port: 443, servername: host, timeout: TIMEOUT_MS });
    const finish = (result) => {
      socket.destroy();
      resolve(result);
    };
    socket.once("secureConnect", () => finish({ validTo: socket.getPeerCertificate().valid_to }));
    socket.once("timeout", () => finish({ errorCode: "ETIMEDOUT" }));
    socket.once("error", (err) => finish({ errorCode: err.code ?? "Error" }));
  });
}

async function readCleanup() {
  try {
    const res = await fetch(CLEANUP_URL, { signal: AbortSignal.timeout(TIMEOUT_MS) });
    return { status: res.status, body: await res.json().catch(() => null) };
  } catch {
    return null;
  }
}

/**
 * @param {string} host
 * @param {{ validTo?: string, errorCode?: string }} result
 * @param {Date} now
 * @returns {string | null}
 */
export function certificateFailure(host, { validTo, errorCode }, now) {
  const name = `security certificate for ${host}`;
  if (errorCode && INVALID_CERT.test(errorCode)) return `${name} is not valid`;
  const daysLeft = (Date.parse(validTo ?? "") - now.getTime()) / DAY_MS;
  if (errorCode || Number.isNaN(daysLeft)) return `${name} could not be checked`;
  return daysLeft < CERT_MIN_DAYS ? `${name} expires in less than ${CERT_MIN_DAYS} days` : null;
}

/**
 * @param {{ status: number, body: { status?: string } | null } | null} response
 * @returns {string | null}
 */
export function cleanupFailure(response) {
  if (response?.status === 200 && response.body?.status === "ok") return null;
  if (response?.body?.status === "stale") return "daily trash cleanup has not succeeded in 2 days";
  return "trash cleanup status could not be read";
}

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Runs every check together; a failing one is tried once more before it counts. */
export async function runChecks(io = { readCertificate, readCleanup, wait, now: new Date() }) {
  const checks = [
    ...CERT_HOSTS.map(
      (host) => async () => certificateFailure(host, await io.readCertificate(host), io.now),
    ),
    async () => cleanupFailure(await io.readCleanup()),
  ];
  const results = await Promise.all(
    checks.map(async (check) => {
      if ((await check()) === null) return null;
      await io.wait(RETRY_WAIT_MS);
      return check();
    }),
  );
  return results.filter((failure) => failure !== null);
}

async function main() {
  const failures = await runChecks();
  if (process.env.SITE_REPORT) {
    fs.writeFileSync(process.env.SITE_REPORT, JSON.stringify({ failures }));
  }
  if (failures.length > 0) console.error(`Site check failed: ${failures.join("; ")}`);
  else console.log("Site check passed");
  process.exitCode = failures.length ? 1 : 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(() => {
    console.error("Site check crashed");
    process.exitCode = 1;
  });
}
