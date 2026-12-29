// @vitest-environment node
//
// QUAL-10 / SEED-007: pure check and alert logic of the scheduled hydration
// monitor. No network and no browser; the Playwright run lives in main().
import { describe, expect, it, vi } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import {
  ATTEMPTS,
  HYDRATION_URL,
  SETTLE_MS,
  evaluate,
  isHydrationError,
} from "../../../scripts/hydration-check.mjs";

const require = createRequire(import.meta.url);
const alert = require("../../../scripts/hydration-alert.cjs");

// Next 16.5 empties window.__next_f once its client runtime has consumed the
// inline RSC chunks (next/dist/client/app-index.js: `length = 0`), so a
// hydrated page has an EMPTY array whose push the runtime has replaced.
const good = {
  status: 200,
  runtimeAttached: true,
  nextVersion: "16.5.1",
  hydrationErrors: 0,
  rocketScripts: 0,
  title: "The Hudson Family",
};

describe("evaluate", () => {
  it("passes a hydrated page", () => {
    expect(evaluate(good)).toEqual([]);
  });

  it("flags a page where the Next.js runtime never started", () => {
    expect(evaluate({ ...good, runtimeAttached: false })).toContain(
      "Next.js client runtime did not start",
    );
    expect(evaluate({ ...good, nextVersion: null })).toContain(
      "Next.js client runtime did not start",
    );
  });

  it("flags rewritten scripts", () => {
    expect(evaluate({ ...good, rocketScripts: 2 })).toContain(
      'script[type="text/rocketscript"] found',
    );
  });

  it("flags a wrong title", () => {
    expect(evaluate({ ...good, title: "Just a moment..." })).toContain(
      'document.title missing "The Hudson Family"',
    );
  });

  it("flags a non-2xx or missing response, even when the error page renders the layout", () => {
    for (const status of [500, 503, 404, 301, null]) {
      expect(evaluate({ ...good, status })).toEqual(["page response was not 2xx"]);
    }
    expect(evaluate({ ...good, status: 204 })).toEqual([]);
  });

  it("flags a hydration error even when the runtime started", () => {
    expect(evaluate({ ...good, hydrationErrors: 1 })).toEqual([
      "React reported a hydration error",
    ]);
  });

  it("reports all five in order", () => {
    expect(
      evaluate({
        status: 502,
        runtimeAttached: false,
        nextVersion: null,
        hydrationErrors: 2,
        rocketScripts: 1,
        title: "x",
      }),
    ).toEqual([
      "page response was not 2xx",
      "Next.js client runtime did not start",
      "React reported a hydration error",
      'script[type="text/rocketscript"] found',
      'document.title missing "The Hudson Family"',
    ]);
  });

  it("recognizes React hydration errors, minified or not", () => {
    expect(
      isHydrationError(
        "Minified React error #418; visit https://react.dev/errors/418?args[]=HTML&args[]= for the full message",
      ),
    ).toBe(true);
    expect(isHydrationError("Minified React error #423; visit https://react.dev/errors/423")).toBe(true);
    expect(
      isHydrationError("Hydration failed because the server rendered HTML didn't match the client."),
    ).toBe(true);
    expect(isHydrationError("Minified React error #4180")).toBe(false);
    expect(isHydrationError("Minified React error #185")).toBe(false);
    expect(isHydrationError("Failed to load resource: 404")).toBe(false);
    expect(isHydrationError(undefined)).toBe(false);
  });

  it("main() checks the response status and listens for page errors before loading", () => {
    const src = fs.readFileSync("scripts/hydration-check.mjs", "utf8");
    const main = src.slice(src.indexOf("async function main"));
    expect(main).toMatch(/const response = await page\.goto\(/);
    expect(main).toContain("status: response ? response.status() : null");
    expect(main.indexOf('page.on("pageerror"')).toBeGreaterThan(-1);
    expect(main.indexOf('page.on("pageerror"')).toBeLessThan(main.indexOf("page.goto("));
    expect(main.indexOf('page.on("console"')).toBeLessThan(main.indexOf("page.goto("));
  });

  it("exposes the fixed constants", () => {
    expect(HYDRATION_URL).toBe("https://thehudsonfam.com/");
    expect(SETTLE_MS).toBe(5000);
    expect(ATTEMPTS).toBe(2);
  });

  it("does not import playwright at module load", () => {
    const src = fs.readFileSync("scripts/hydration-check.mjs", "utf8");
    expect(src).not.toMatch(/^import .*playwright/m);
    expect(src).toContain('await import("playwright")');
  });
});

describe("alert decisions and bodies", () => {
  const issue = { number: 7 };

  it("decides open, comment, close or none", () => {
    expect(alert.decideAlert({ failed: true, issue: null })).toBe("open");
    expect(alert.decideAlert({ failed: true, issue })).toBe("comment");
    expect(alert.decideAlert({ failed: false, issue })).toBe("close");
    expect(alert.decideAlert({ failed: false, issue: null })).toBe("none");
  });

  it("formats UTC dates", () => {
    expect(alert.formatUtc(new Date("2026-12-19T07:41:09Z"))).toBe(
      "2026-12-19 07:41",
    );
  });

  it("builds the exact UI-SPEC bodies", () => {
    expect(
      alert.firstFailureBody({
        date: "2026-12-19 07:41",
        failures: ["Next.js client runtime did not start", "b"],
        runUrl: "https://example.test/run/1",
      }),
    ).toBe(
      "The daily check of https://thehudsonfam.com failed on 2026-12-19 07:41 (UTC). Failed: Next.js client runtime did not start; b. Run: https://example.test/run/1. Pages not starting usually means Cloudflare Rocket Loader or a similar proxy rewrote the scripts. See SEED-007.",
    );
    expect(
      alert.stillFailingBody({
        date: "2026-12-19 07:41",
        failures: ["a"],
        runUrl: "https://example.test/run/1",
      }),
    ).toBe(
      "Still failing as of 2026-12-19 07:41 (UTC). Failed: a. Run: https://example.test/run/1.",
    );
    expect(alert.recoveredBody({ date: "2026-12-19 07:41" })).toBe(
      "The check passed on 2026-12-19 07:41 (UTC). Closing.",
    );
    expect(alert.ISSUE_TITLE).toBe("Production daily check failed");
  });

  it("falls back when the report is missing or invalid", () => {
    const missing = path.join(os.tmpdir(), "no-such-hydration-report.json");
    expect(alert.readFailures(missing)).toEqual([
      "the check did not finish (see the run log)",
    ]);
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "hyd-"));
    const bad = path.join(dir, "r.json");
    fs.writeFileSync(bad, "not json");
    expect(alert.readFailures(bad)).toEqual([
      "the check did not finish (see the run log)",
    ]);
    const ok = path.join(dir, "ok.json");
    fs.writeFileSync(ok, JSON.stringify({ failures: ["x"] }));
    expect(alert.readFailures(ok)).toEqual(["x"]);
    fs.rmSync(dir, { recursive: true, force: true });
  });
});

describe("runAlert", () => {
  const context = {
    repo: { owner: "o", repo: "r" },
    serverUrl: "https://github.example",
    runId: 42,
  };
  const now = new Date("2026-12-19T07:41:09Z");
  const runUrl = "https://github.example/o/r/actions/runs/42";

  const bot = { login: "github-actions[bot]" };

  // `open` is every open issue across all pages; github.paginate flattens them.
  function fake(open: unknown[] = []) {
    const issues = {
      listForRepo: vi.fn(async () => ({ data: open })),
      create: vi.fn<(p: Record<string, unknown>) => Promise<object>>(async () => ({})),
      createComment: vi.fn(async () => ({})),
      update: vi.fn(async () => ({})),
    };
    const paginate = vi.fn<(fn: unknown, params: unknown) => Promise<unknown[]>>(async () => open);
    return { github: { rest: { issues }, paginate }, issues, paginate };
  }

  it("opens an issue with the label on first failure", async () => {
    const { github, issues, paginate } = fake();
    await alert.runAlert({ github, context, failed: true, failures: ["a"], now });
    expect(alert.ISSUE_CREATOR).toBe("github-actions[bot]");
    expect(paginate).toHaveBeenCalledWith(issues.listForRepo, {
      owner: "o",
      repo: "r",
      state: "open",
      creator: "github-actions[bot]",
      per_page: 100,
    });
    expect(issues.create).toHaveBeenCalledWith({
      owner: "o",
      repo: "r",
      title: "Production daily check failed",
      body: alert.firstFailureBody({
        date: "2026-12-19 07:41",
        failures: ["a"],
        runUrl,
      }),
      labels: ["monitoring"],
    });
  });

  it("retries once without labels on 403 or 422", async () => {
    for (const status of [403, 422]) {
      const { github, issues } = fake();
      issues.create.mockRejectedValueOnce(Object.assign(new Error("x"), { status }));
      await alert.runAlert({ github, context, failed: true, failures: ["a"], now });
      expect(issues.create).toHaveBeenCalledTimes(2);
      expect(issues.create.mock.calls[1][0]).not.toHaveProperty("labels");
    }
  });

  it("comments on a later failure, ignoring pull requests and other titles", async () => {
    const { github, issues } = fake([
      { number: 1, title: "Production daily check failed", pull_request: {}, user: bot },
      { number: 2, title: "Something else", user: bot },
      { number: 3, title: "Production daily check failed", user: bot },
    ]);
    await alert.runAlert({ github, context, failed: true, failures: ["a"], now });
    expect(issues.create).not.toHaveBeenCalled();
    expect(issues.createComment).toHaveBeenCalledWith({
      owner: "o",
      repo: "r",
      issue_number: 3,
      body: alert.stillFailingBody({ date: "2026-12-19 07:41", failures: ["a"], runUrl }),
    });
  });

  it("comments then closes on recovery", async () => {
    const { github, issues } = fake([
      { number: 3, title: "Production daily check failed", user: bot },
    ]);
    await alert.runAlert({ github, context, failed: false, failures: [], now });
    expect(issues.createComment).toHaveBeenCalledWith({
      owner: "o",
      repo: "r",
      issue_number: 3,
      body: alert.recoveredBody({ date: "2026-12-19 07:41" }),
    });
    expect(issues.update).toHaveBeenCalledWith({
      owner: "o",
      repo: "r",
      issue_number: 3,
      state: "closed",
    });
  });

  it("finds the alert past the first page of open issues", async () => {
    const filler = Array.from({ length: 150 }, (_, i) => ({ number: 100 + i, title: `Issue ${i}`, user: bot }));
    const { github, issues } = fake([...filler, { number: 7, title: "Production daily check failed", user: bot }]);
    await alert.runAlert({ github, context, failed: true, failures: ["a"], now });
    expect(issues.create).not.toHaveBeenCalled();
    expect(issues.createComment).toHaveBeenCalledWith(expect.objectContaining({ issue_number: 7 }));
  });

  it("ignores an issue with the alert title opened by someone else", async () => {
    const { github, issues } = fake([
      { number: 9, title: "Production daily check failed", user: { login: "someone" } },
    ]);
    await alert.runAlert({ github, context, failed: false, failures: [], now });
    expect(issues.createComment).not.toHaveBeenCalled();
    expect(issues.update).not.toHaveBeenCalled();
    await alert.runAlert({ github, context, failed: true, failures: ["a"], now });
    expect(issues.create).toHaveBeenCalledTimes(1);
  });

  it("does nothing when green with no open issue", async () => {
    const { github, issues } = fake();
    await alert.runAlert({ github, context, failed: false, failures: [], now });
    expect(issues.create).not.toHaveBeenCalled();
    expect(issues.createComment).not.toHaveBeenCalled();
    expect(issues.update).not.toHaveBeenCalled();
  });
});
