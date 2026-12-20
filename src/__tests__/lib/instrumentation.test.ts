// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
import { register } from "@/instrumentation";
import { REQUIRED_SERVER_ENV } from "@/lib/env";

function stubRequired(present: boolean) {
  for (const name of REQUIRED_SERVER_ENV) {
    let value = "x";
    if (name === "R2_ENDPOINT") value = "https://example.invalid";
    if (name === "BETTER_AUTH_SECRET") value = "placeholder-secret-0123456789abcdefghij";
    vi.stubEnv(name, present ? value : "");
  }
}

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("register", () => {
  it("skips on the edge runtime", async () => {
    vi.stubEnv("NEXT_RUNTIME", "edge");
    vi.stubEnv("NEXT_PHASE", "");
    vi.stubEnv("VERCEL_ENV", "production");
    stubRequired(false);
    await expect(register()).resolves.toBeUndefined();
  });

  it("skips during next build", async () => {
    vi.stubEnv("NEXT_RUNTIME", "nodejs");
    vi.stubEnv("NEXT_PHASE", "phase-production-build");
    vi.stubEnv("VERCEL_ENV", "production");
    stubRequired(false);
    await expect(register()).resolves.toBeUndefined();
  });

  it("rejects on production with missing vars", async () => {
    vi.stubEnv("NEXT_RUNTIME", "nodejs");
    vi.stubEnv("NEXT_PHASE", "");
    vi.stubEnv("VERCEL_ENV", "production");
    stubRequired(false);
    await expect(register()).rejects.toThrow("Missing or invalid server env vars:");
  });

  it("resolves on preview with all vars", async () => {
    vi.stubEnv("NEXT_RUNTIME", "nodejs");
    vi.stubEnv("NEXT_PHASE", "");
    vi.stubEnv("VERCEL_ENV", "preview");
    stubRequired(true);
    await expect(register()).resolves.toBeUndefined();
  });
});
