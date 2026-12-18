// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
import { parseServerEnv, validateServerEnv, REQUIRED_SERVER_ENV } from "@/lib/env";

const SENTINEL = "sentinel-secret-value-123";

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
