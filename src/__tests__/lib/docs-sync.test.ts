// @vitest-environment node
//
// QUAL-08 drift guard for committed docs: PROJECT.md, STATE.md and the
// globals.css comments must keep matching the code. CLAUDE.md is local-only
// (gitignored) and is not checked here.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = process.cwd();
const read = (rel: string) => readFileSync(join(ROOT, rel), "utf8");

const pkg = JSON.parse(read("package.json")) as {
  dependencies: Record<string, string>;
  devDependencies: Record<string, string>;
};
const versionOf = (name: string) =>
  (pkg.dependencies[name] ?? pkg.devDependencies[name]).replace(/^[\^~]/, "");

const project = read(".planning/PROJECT.md");
const state = read(".planning/STATE.md");
const globals = read("src/styles/globals.css");

describe("PROJECT.md matches package.json and the route tree", () => {
  it("states the installed next version", () => {
    expect(project).toContain(`Next.js ${versionOf("next")}`);
  });

  it("states the installed tailwindcss version", () => {
    expect(project).toContain(`Tailwind CSS v${versionOf("tailwindcss")}`);
  });

  it("states the Prisma major", () => {
    expect(versionOf("prisma")).toMatch(/^7\./);
    expect(project).toContain("Prisma 7");
  });

  it("has no stale framework versions", () => {
    expect(project).not.toMatch(/Next\.js 16\.2\b/);
    expect(project).not.toContain("Tailwind 4.2");
    expect(project).not.toContain("Tailwind CSS v4.2");
  });

  it("does not describe a deleted (admin) route group", () => {
    expect(project).not.toContain("(admin)");
  });

  it("describes a light-only site", () => {
    expect(project).not.toContain("dark theme");
    expect(project).not.toContain("light/dark");
  });

  it("does not list Events in the public navigation", () => {
    expect(project).not.toContain("Home · Recipes · Photos · Events");
  });

  it("documents the alt-text worker and the hydration monitor", () => {
    expect(project).toContain("alt-text worker");
    expect(project).toContain("hydration monitor");
  });
});

describe("STATE.md records the accepted residuals and operations", () => {
  it("keeps the D-13 contrast residual with the four measured pairs", () => {
    expect(state).toContain("D-13");
    for (const ratio of ["3.93", "3.65", "2.99", "4.38"]) {
      expect(state).toContain(ratio);
    }
    expect(state).toContain("tokens unchanged");
  });

  it("keeps the 60-day scheduled-workflow caveat", () => {
    expect(state).toContain("60 days");
  });

  it("keeps the worker operations facts", () => {
    expect(state).toContain("hudsonfam-worker");
    expect(state).toContain("com.thehudsonfam.alt-text-worker");
  });

  it("no longer carries the resolved tsc-error row", () => {
    expect(state).not.toMatch(/6 tsc errors/);
  });
});

describe("committed docs stay public-safe (I-5)", () => {
  it("has no absolute home-directory paths", () => {
    expect(project).not.toContain("/Users/");
    expect(state).not.toContain("/Users/");
  });
});

describe("globals.css comments", () => {
  it("does not mention the removed job pipeline", () => {
    expect(globals).not.toContain("job pipeline");
  });
});
