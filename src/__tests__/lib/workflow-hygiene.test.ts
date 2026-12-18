// @vitest-environment node
//
// QUAL-02 / DEPS-17 guardrail (D-11). Job names are branch-protection contexts,
// checkouts never persist the token, actions are SHA-pinned, and the audit gate
// is PR + daily + manual and high/critical only. No YAML library on purpose:
// the workflows are checked as text.
import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const WF_DIR = path.join(ROOT, ".github", "workflows");

const workflows = fs
  .readdirSync(WF_DIR)
  .filter((f) => /\.ya?ml$/.test(f))
  .map((f) => {
    const text = fs.readFileSync(path.join(WF_DIR, f), "utf8");
    const code = text
      .split("\n")
      .filter((l) => !l.trim().startsWith("#"))
      .join("\n");
    return { file: f, text, code, lines: text.split("\n") };
  });

const read = (p: string) => fs.readFileSync(path.join(ROOT, p), "utf8");
const wf = (name: string) => {
  const w = workflows.find((x) => x.file === name);
  if (!w) throw new Error(`missing workflow ${name}`);
  return w;
};

describe("workflow hygiene", () => {
  it("has at least the ci and audit workflows", () => {
    const names = workflows.map((w) => w.file);
    expect(names).toContain("ci.yml");
    expect(names).toContain("audit.yml");
  });

  it("pins every action to a 40-hex SHA with a version comment", () => {
    for (const w of workflows) {
      const uses = w.lines.filter((l) => /^\s*(-\s+)?uses:/.test(l));
      for (const l of uses) {
        expect(
          l,
          `${w.file}: unpinned action`,
        ).toMatch(/uses: [\w.-]+\/[\w.-]+@[0-9a-f]{40} # v\d+\.\d+\.\d+/);
      }
    }
  });

  it("sets persist-credentials: false on every checkout", () => {
    for (const w of workflows) {
      w.lines.forEach((l, i) => {
        if (!l.includes("uses: actions/checkout@")) return;
        const following = w.lines.slice(i + 1, i + 4).join("\n");
        expect(
          following,
          `${w.file}: checkout at line ${i + 1} persists credentials`,
        ).toMatch(/with:\s*\n\s+persist-credentials: false/);
      });
    }
  });

  it("never pushes, tags, comments or ignores advisories", () => {
    const banned = [
      "pull_request_target",
      "git push",
      "git tag",
      "gh pr",
      "gh issue",
      "gh release",
      "--ignore",
    ];
    for (const w of workflows) {
      for (const b of banned) {
        expect(w.code.includes(b), `${w.file}: contains "${b}"`).toBe(false);
      }
    }
  });

  it("references no secrets in any spelling", () => {
    // Whitespace is stripped so `${{secrets.X}}` and `${{  secrets.X }}` match
    // the same as the canonical form.
    const bannedCompact = ["secrets:inherit", "secrets[", "toJSON(secrets)"];
    for (const w of workflows) {
      const compact = w.code.replace(/\s+/g, "");
      expect(
        /\$\{\{[^}]*\bsecrets\b/.test(w.code.replace(/\s+/g, " ")),
        `${w.file}: interpolates secrets`,
      ).toBe(false);
      for (const b of bannedCompact) {
        expect(compact.includes(b), `${w.file}: contains "${b}"`).toBe(false);
      }
    }
  });

  it("never interpolates untrusted context into a run script", () => {
    const untrusted =
      /\$\{\{[^}]*\b(github\.event|github\.head_ref|github\.actor|github\.ref_name|inputs|env\.[A-Za-z_]*(TITLE|BODY|REF))\b/;
    for (const w of workflows) {
      let runIndent = -1;
      w.code.split("\n").forEach((line, i) => {
        const indent = line.length - line.trimStart().length;
        const m = /^(\s*)(?:-\s+)?run:\s*(.*)$/.exec(line);
        let inRun = false;
        if (m) {
          runIndent = m[1].length + (line.trimStart().startsWith("-") ? 2 : 0);
          inRun = true;
        } else if (runIndent >= 0 && line.trim() !== "") {
          if (indent > runIndent) inRun = true;
          else runIndent = -1;
        }
        if (inRun) {
          expect(
            untrusted.test(line),
            `${w.file}:${i + 1}: untrusted context in run script`,
          ).toBe(false);
        }
      });
    }
  });

  it("pins the same bun version as package.json packageManager (IN-04)", () => {
    const pm = /^bun@(\d+\.\d+\.\d+)$/.exec(
      JSON.parse(read("package.json")).packageManager ?? "",
    );
    expect(pm).not.toBeNull();
    const pins = workflows.flatMap((w) =>
      [...w.code.matchAll(/^\s*bun-version:\s*(\S+)\s*$/gm)].map((m) => ({
        file: w.file,
        v: m[1],
      })),
    );
    expect(pins.length).toBeGreaterThan(0);
    for (const p of pins) {
      expect(p.v, `${p.file}: bun-version drifted from packageManager`).toBe(
        pm![1],
      );
    }
  });

  it("has read-only top-level permissions", () => {
    for (const w of workflows) {
      expect(w.code, `${w.file}: permissions`).toMatch(
        /^permissions:\s*\n\s+contents: read/m,
      );
      expect(w.code.includes(": write"), `${w.file}: write permission`).toBe(
        false,
      );
    }
  });

  it("keeps the ci job names and the hermetic build commands (D-01, D-02)", () => {
    const ci = wf("ci.yml");
    const names = [...ci.code.matchAll(/^\s{4}name: (.+)$/gm)].map((m) => m[1]);
    expect(names).toEqual(["lint · typecheck · test", "prisma validate · build"]);
    expect(ci.code).toContain("run: bunx prisma validate");
    expect(ci.code).toContain("run: bun run build");
    expect(
      /^\s+DATABASE_URL:/m.test(ci.code),
      "ci.yml must leave DATABASE_URL unset",
    ).toBe(false);
  });

  it("runs the audit gate on PR, schedule and dispatch, high/critical only (D-07, D-08)", () => {
    const a = wf("audit.yml");
    expect(a.code).toMatch(/^\s{2}pull_request:/m);
    expect(a.code).toMatch(/^\s{2}schedule:\s*\n\s+- cron: /m);
    expect(a.code).toMatch(/^\s{2}workflow_dispatch:/m);
    expect(a.code).toMatch(/^\s{4}name: audit$/m);
    expect(a.code).toMatch(/^\s+run: bun audit --audit-level=high$/m);
    expect(a.code).not.toMatch(/paths:/);
  });

  it("dropped Renovate and keeps Dependabot PRs off (D-04..D-06)", () => {
    expect(fs.existsSync(path.join(ROOT, "renovate.json"))).toBe(false);
    expect(read(".github/dependabot.yml")).toContain(
      "open-pull-requests-limit: 0",
    );
  });
});
