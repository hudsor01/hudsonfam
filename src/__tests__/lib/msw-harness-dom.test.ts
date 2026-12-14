// The default test environment is happy-dom, whose fetch sends a CORS preflight
// (OPTIONS) before a credentialed JSON POST. The Resend guard must answer every
// method on the Resend origin, so neither the preflight nor the send ever
// reaches the real API while .env.local's key is loaded (DEPS-09, T-45-12).
import { afterEach, describe, expect, it, vi } from "vitest";

afterEach(() => {
  vi.restoreAllMocks();
});

describe("MSW harness guard (happy-dom)", () => {
  it("answers a preflighted Resend send with the default 500 and never warns about Resend", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: "Bearer test", "Content-Type": "application/json" },
      body: "{}",
    });
    expect(res.status).toBe(500);
    const json = (await res.json()) as { name: string };
    expect(json.name).toBe("unmocked_in_tests");
    const text = warn.mock.calls.map((c) => c.join(" ")).join("\n");
    expect(text).not.toContain("api.resend.com");
  });
});
