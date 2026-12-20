// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
import { parseServerEnv, validateServerEnv, REQUIRED_SERVER_ENV, SERVER_ENV_SCHEMA } from "@/lib/env";

const SENTINEL = "sentinel-secret-value-0123456789abcdef";

function fullEnv(extra: Record<string, string | undefined> = {}) {
  return {
    DATABASE_URL: "x",
    BETTER_AUTH_SECRET: SENTINEL,
    GOOGLE_CLIENT_ID: "x",
    GOOGLE_CLIENT_SECRET: "x",
    R2_ENDPOINT: "https://example.invalid",
    R2_ACCESS_KEY_ID: "x",
    R2_SECRET_ACCESS_KEY: "x",
    R2_BUCKET: "x",
    RESEND_API_KEY: "x",
    ...extra,
  };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("parseServerEnv", () => {
  it("accepts a complete env with or without optional vars", () => {
    expect(parseServerEnv(fullEnv())).toEqual({ ok: true });
    expect(
      parseServerEnv(fullEnv({ OWNER_EMAIL: "a@b.c", BETTER_AUTH_URL: "http://localhost:3000" })),
    ).toEqual({ ok: true });
  });

  it("reports all required names for the CI shape and never DIRECT_DATABASE_URL", () => {
    const r = parseServerEnv({
      DIRECT_DATABASE_URL: "postgresql://user:password@localhost:5432/db",
    });
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.invalid).toEqual([...REQUIRED_SERVER_ENV].sort());
      expect(r.invalid).not.toContain("DIRECT_DATABASE_URL");
    }
  });

  it("flags a malformed R2_ENDPOINT and a whitespace-only secret", () => {
    const a = parseServerEnv(fullEnv({ R2_ENDPOINT: "not a url" }));
    expect(a.ok === false && a.invalid).toContain("R2_ENDPOINT");
    const b = parseServerEnv(fullEnv({ BETTER_AUTH_SECRET: "   " }));
    expect(b.ok === false && b.invalid).toContain("BETTER_AUTH_SECRET");
    const c = parseServerEnv(fullEnv({ RESEND_API_KEY: "   " }));
    expect(c.ok === false && c.invalid).toContain("RESEND_API_KEY");
  });

  describe("CRON_SECRET (optional; the cron route fails closed without it)", () => {
    it("accepts a missing CRON_SECRET", () => {
      expect(parseServerEnv(fullEnv({ CRON_SECRET: undefined }))).toEqual({ ok: true });
    });

    it("rejects a short CRON_SECRET by name only", () => {
      const r = parseServerEnv(fullEnv({ CRON_SECRET: "a1b2c3d4e5" }));
      expect(r.ok).toBe(false);
      if (!r.ok) {
        expect(r.invalid).toEqual(["CRON_SECRET"]);
        expect(JSON.stringify(r)).not.toContain("a1b2c3d4e5");
      }
    });

    it("rejects a whitespace-padded short CRON_SECRET (trimmed before the length check)", () => {
      const r = parseServerEnv(fullEnv({ CRON_SECRET: `   ${"a".repeat(10)}        ` }));
      expect(r.ok === false && r.invalid).toContain("CRON_SECRET");
    });

    it("accepts a 32-character CRON_SECRET", () => {
      expect(parseServerEnv(fullEnv({ CRON_SECRET: "a1".repeat(16) }))).toEqual({ ok: true });
    });

    it("is not a required name", () => {
      expect(REQUIRED_SERVER_ENV as readonly string[]).not.toContain("CRON_SECRET");
    });
  });

  describe("BETTER_AUTH_SECRET length (IN-03 / D-13)", () => {
    it("rejects 31 characters by name only", () => {
      const secret = "s".repeat(31);
      const r = parseServerEnv(fullEnv({ BETTER_AUTH_SECRET: secret }));
      expect(r.ok === false && r.invalid).toEqual(["BETTER_AUTH_SECRET"]);
      expect(JSON.stringify(r)).not.toContain(secret);
    });

    it("accepts 32 characters", () => {
      expect(parseServerEnv(fullEnv({ BETTER_AUTH_SECRET: "s".repeat(32) }))).toEqual({ ok: true });
    });

    it("trims before counting (31 characters padded with spaces is rejected)", () => {
      const padded = `${"s".repeat(31)}${" ".repeat(9)}`;
      const r = parseServerEnv(fullEnv({ BETTER_AUTH_SECRET: padded }));
      expect(r.ok === false && r.invalid).toContain("BETTER_AUTH_SECRET");
    });

    it("validateServerEnv error never contains the value", () => {
      const secret = "short-secret-value";
      let msg = "";
      try {
        validateServerEnv(fullEnv({ BETTER_AUTH_SECRET: secret, VERCEL_ENV: "production" }));
      } catch (e) {
        msg = (e as Error).message;
      }
      expect(msg).toContain("BETTER_AUTH_SECRET");
      expect(msg).not.toContain(secret);
    });
  });

  describe("REQUIRED_SERVER_ENV is derived from the schema (IN-02 / D-12)", () => {
    it("is exactly the nine required names", () => {
      expect([...REQUIRED_SERVER_ENV].sort()).toEqual(
        [
          "BETTER_AUTH_SECRET",
          "DATABASE_URL",
          "GOOGLE_CLIENT_ID",
          "GOOGLE_CLIENT_SECRET",
          "R2_ACCESS_KEY_ID",
          "R2_BUCKET",
          "R2_ENDPOINT",
          "R2_SECRET_ACCESS_KEY",
          "RESEND_API_KEY",
        ].sort(),
      );
      for (const optional of ["OWNER_EMAIL", "BETTER_AUTH_URL", "CRON_SECRET"]) {
        expect(REQUIRED_SERVER_ENV).not.toContain(optional);
      }
    });

    it("a key is required exactly when its schema rejects undefined", () => {
      for (const [key, schema] of Object.entries(SERVER_ENV_SCHEMA.shape)) {
        expect(REQUIRED_SERVER_ENV.includes(key)).toBe(!schema.safeParse(undefined).success);
      }
    });
  });

  it("never leaks values in the result", () => {
    const r = parseServerEnv(fullEnv({ R2_ENDPOINT: "not a url", DATABASE_URL: undefined }));
    expect(JSON.stringify(r)).not.toContain(SENTINEL);
    expect(JSON.stringify(r)).not.toContain("not a url");
  });
});

describe("validateServerEnv", () => {
  const bad = { BETTER_AUTH_SECRET: SENTINEL };

  it.each(["production", "preview"])("throws names-only on VERCEL_ENV=%s", (v) => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    let msg = "";
    try {
      validateServerEnv({ ...bad, VERCEL_ENV: v });
    } catch (e) {
      msg = (e as Error).message;
    }
    expect(msg.startsWith("Missing or invalid server env vars:")).toBe(true);
    expect(msg).not.toContain(SENTINEL);
    expect(warn).not.toHaveBeenCalled();
  });

  it.each(["development", undefined])("warns once without throwing on VERCEL_ENV=%s", (v) => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(() =>
      validateServerEnv({ ...bad, RESEND_API_KEY: "x", VERCEL_ENV: v }),
    ).not.toThrow();
    expect(warn).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(warn.mock.calls)).not.toContain(SENTINEL);
  });

  it.each(["development", undefined])(
    "throws on VERCEL_ENV=%s when RESEND_API_KEY is missing",
    (v) => {
      const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
      let msg = "";
      try {
        validateServerEnv({ ...bad, VERCEL_ENV: v });
      } catch (e) {
        msg = (e as Error).message;
      }
      expect(msg.startsWith("Missing or invalid server env vars:")).toBe(true);
      expect(msg).toContain("RESEND_API_KEY");
      expect(msg).not.toContain(SENTINEL);
      expect(warn).not.toHaveBeenCalled();
    },
  );

  it("neither throws nor warns for a complete env", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(() => validateServerEnv(fullEnv({ VERCEL_ENV: "production" }))).not.toThrow();
    expect(warn).not.toHaveBeenCalled();
  });
});
