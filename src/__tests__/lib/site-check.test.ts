// @vitest-environment node
//
// Certificate and trash cleanup parts of the daily production check. No network.
import { describe, expect, it, vi } from "vitest";
import { createRequire } from "node:module";
import {
  CERT_HOSTS,
  CERT_MIN_DAYS,
  certificateFailure,
  cleanupFailure,
  runChecks,
} from "../../../scripts/site-check.mjs";

const alert = createRequire(import.meta.url)("../../../scripts/hydration-alert.cjs");
const now = new Date("2026-12-30T07:41:00Z");
const inDays = (n: number) => new Date(now.getTime() + n * 86_400_000).toUTCString();

describe("certificateFailure", () => {
  it("covers both addresses and warns 14 days ahead", () => {
    expect(CERT_HOSTS).toEqual(["thehudsonfam.com", "www.thehudsonfam.com"]);
    expect(CERT_MIN_DAYS).toBe(14);
  });

  it.each([
    [{ validTo: inDays(60) }, null],
    [{ validTo: inDays(14.1) }, null],
    [{ validTo: inDays(13.9) }, "security certificate for h expires in less than 14 days"],
    [{ validTo: inDays(-1) }, "security certificate for h expires in less than 14 days"],
    [{ errorCode: "CERT_HAS_EXPIRED" }, "security certificate for h is not valid"],
    [{ errorCode: "ERR_TLS_CERT_ALTNAME_INVALID" }, "security certificate for h is not valid"],
    [{ errorCode: "ECONNRESET" }, "security certificate for h could not be checked"],
    [{ validTo: "nonsense" }, "security certificate for h could not be checked"],
    [{}, "security certificate for h could not be checked"],
  ])("%j", (result, expected) => {
    expect(certificateFailure("h", result, now)).toBe(expected);
  });
});

describe("cleanupFailure", () => {
  it.each([
    [{ status: 200, body: { status: "ok" } }, null],
    [{ status: 503, body: { status: "stale" } }, "daily trash cleanup has not succeeded in 2 days"],
    [{ status: 503, body: { status: "unknown" } }, "trash cleanup status could not be read"],
    [{ status: 200, body: null }, "trash cleanup status could not be read"],
    [{ status: 404, body: null }, "trash cleanup status could not be read"],
    [null, "trash cleanup status could not be read"],
  ])("%j", (response, expected) => {
    expect(cleanupFailure(response)).toBe(expected);
  });
});

describe("runChecks", () => {
  const good = {
    readCertificate: vi.fn(async () => ({ validTo: inDays(60) })),
    readCleanup: vi.fn(async () => ({ status: 200, body: { status: "ok" } })),
    wait: vi.fn(async () => {}),
    now,
  };

  it("passes a healthy site", async () => {
    expect(await runChecks(good)).toEqual([]);
  });

  it("retries once before reporting, so a blip opens no issue", async () => {
    const readCertificate = vi
      .fn(async (): Promise<object> => ({ validTo: inDays(60) }))
      .mockResolvedValueOnce({ errorCode: "ECONNRESET" });
    expect(await runChecks({ ...good, readCertificate })).toEqual([]);
  });

  it("reports every problem together", async () => {
    expect(
      await runChecks({
        ...good,
        readCertificate: async () => ({ validTo: inDays(3) }),
        readCleanup: async () => ({ status: 503, body: { status: "stale" } }),
      }),
    ).toEqual([
      "security certificate for thehudsonfam.com expires in less than 14 days",
      "security certificate for www.thehudsonfam.com expires in less than 14 days",
      "daily trash cleanup has not succeeded in 2 days",
    ]);
  });
});

describe("alert text", () => {
  const body = (failures: string[]) =>
    alert.firstFailureBody({ date: "2026-12-30 07:41", failures, runUrl: "u" });

  it("gives the hint that fits the failure, and only that one", () => {
    const cert = body(["security certificate for h is not valid"]);
    expect(cert).toContain("Vercel project's Domains page");
    expect(cert).not.toContain("Rocket Loader");
    const trash = body(["daily trash cleanup has not succeeded in 2 days"]);
    expect(trash).toContain("CRON_SECRET");
    expect(trash).not.toContain("Domains page");
    expect(body(["Next.js client runtime did not start"])).toContain("Rocket Loader");
  });

  it("names the current failures in later comments, so a new problem is not hidden", () => {
    expect(alert.stillFailingBody({ date: "d", failures: ["a", "b"], runUrl: "u" })).toBe(
      "Still failing as of d (UTC). Failed: a; b. Run: u.",
    );
  });
});
