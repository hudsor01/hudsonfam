// @vitest-environment node
// The harness must never send real email (default Resend 500 handler) and must
// warn on unhandled requests. This file guards both across MSW upgrades (DEPS-09).
import { afterEach, describe, expect, it, vi } from "vitest";

afterEach(() => {
  vi.restoreAllMocks();
});

describe("MSW harness guard", () => {
  it("answers an unmocked Resend send with the default 500 handler", async () => {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      body: "{}",
    });
    expect(res.status).toBe(500);
    const json = (await res.json()) as { name: string };
    expect(json.name).toBe("unmocked_in_tests");
  });

  it("warns on an unhandled request, naming its URL", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    await fetch("http://msw-harness-unhandled.invalid/path").catch(() => {});
    const text = warn.mock.calls.map((c) => c.join(" ")).join("\n");
    expect(text).toContain("msw-harness-unhandled.invalid/path");
  });
});
