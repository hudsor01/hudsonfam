// QUAL-10 / SEED-007: external hydration check of production.
//
// Run with Node in CI: `node scripts/hydration-check.mjs`. Loads the site in
// headless Chromium and asserts: the page answered 2xx; the Next.js client
// runtime started (took over window.__next_f, replacing its push, and set
// window.next.version); React reported no hydration error (Next sends
// recoverable errors to reportError, so they surface as page errors; the
// production build minifies them to React error #418); no script was
// rewritten to type="text/rocketscript"; and the document title carries the
// site name. The runtime check alone proves the scripts ran, not that
// hydration matched, hence the separate hydration-error check. Next 16.5
// empties __next_f after consuming the inline chunks
// (next/dist/client/app-index.js), so an empty array is the healthy state; a
// page whose scripts never ran keeps the native push. When HYDRATION_REPORT is
// set, a `{ failures }` JSON file is written there for the alert step. Exits 1
// on failure. Prints only the failure list, never headers or cookies.
import fs from "node:fs";
import { pathToFileURL } from "node:url";

export const HYDRATION_URL = "https://thehudsonfam.com/";
export const SETTLE_MS = 5000;
export const ATTEMPTS = 2;
export const RETRY_WAIT_MS = 10000;

// React's hydration errors: development text, or the minified production
// codes (#418 mismatch in React 19; #423 and #425 in React 18).
const HYDRATION_ERROR = /hydrat|Minified React error #(418|423|425)\b/i;

/** True when a browser error or console message is a React hydration error. */
export function isHydrationError(message) {
  return HYDRATION_ERROR.test(String(message ?? ""));
}

/**
 * @param {{ status: number | null, runtimeAttached: boolean, nextVersion: string | null, hydrationErrors: number, rocketScripts: number, title: string }} snapshot
 * @returns {string[]} failed assertion names (empty when healthy)
 */
export function evaluate(snapshot) {
  const failures = [];
  if (!(typeof snapshot.status === "number" && snapshot.status >= 200 && snapshot.status < 300)) {
    failures.push("page response was not 2xx");
  }
  if (!snapshot.runtimeAttached || !snapshot.nextVersion) {
    failures.push("Next.js client runtime did not start");
  }
  if (snapshot.hydrationErrors > 0) {
    failures.push("React reported a hydration error");
  }
  if (snapshot.rocketScripts > 0) {
    failures.push('script[type="text/rocketscript"] found');
  }
  if (!String(snapshot.title ?? "").includes("The Hudson Family")) {
    failures.push('document.title missing "The Hudson Family"');
  }
  return failures;
}

async function main() {
  const { chromium } = await import("playwright");
  let failures = ["the check did not finish (see the run log)"];
  const browser = await chromium.launch({ headless: true });
  try {
    for (let attempt = 1; attempt <= ATTEMPTS; attempt += 1) {
      const page = await browser.newPage();
      let hydrationErrors = 0;
      page.on("pageerror", (err) => {
        if (isHydrationError(err.message)) hydrationErrors += 1;
      });
      page.on("console", (msg) => {
        if (msg.type() === "error" && isHydrationError(msg.text())) hydrationErrors += 1;
      });
      try {
        const response = await page.goto(HYDRATION_URL, { waitUntil: "load", timeout: 30000 });
        await page.waitForTimeout(SETTLE_MS);
        const inPage = await page.evaluate(() => ({
          runtimeAttached:
            Array.isArray(window.__next_f) &&
            window.__next_f.push !== Array.prototype.push,
          nextVersion:
            typeof window.next?.version === "string"
              ? window.next.version
              : null,
          rocketScripts: document.querySelectorAll(
            'script[type="text/rocketscript"]',
          ).length,
          title: document.title,
        }));
        failures = evaluate({
          ...inPage,
          status: response ? response.status() : null,
          hydrationErrors,
        });
      } catch {
        failures = ["the check did not finish (see the run log)"];
      } finally {
        await page.close();
      }
      if (failures.length === 0) break;
      if (attempt < ATTEMPTS) {
        await new Promise((r) => setTimeout(r, RETRY_WAIT_MS));
      }
    }
  } finally {
    await browser.close();
  }
  if (process.env.HYDRATION_REPORT) {
    fs.writeFileSync(
      process.env.HYDRATION_REPORT,
      JSON.stringify({ failures }),
    );
  }
  if (failures.length > 0) console.error(`Hydration check failed: ${failures.join("; ")}`);
  else console.log("Hydration check passed");
  process.exitCode = failures.length ? 1 : 0;
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  main().catch(() => {
    console.error("Hydration check crashed");
    process.exitCode = 1;
  });
}
