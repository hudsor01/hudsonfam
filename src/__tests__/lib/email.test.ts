// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { http, HttpResponse } from "msw";
import { server } from "../mocks/server";
import { prismaMock } from "../mocks/prisma";
import {
  consumeRecipientCap,
  escapeUserName,
  inviteSignupUrl,
  recipientCapKey,
  sendAuthEmail,
  sendInviteEmail,
  sendTemplatedEmail,
  withVerifyCallback,
} from "@/lib/email";
import { EMAIL_FROM } from "@/lib/email-templates";

const URL_ = "https://example.com/api/auth/verify-email?token=tok-abc";
const TOKEN = "tok-abc-secret-token";
const ADDR = "kid@example.com";

type Captured = { body: unknown; headers: Headers };
let captured: Captured[];

function respondWith(...responses: Array<() => Response>) {
  let i = 0;
  server.use(
    http.post("https://api.resend.com/emails", async ({ request }) => {
      captured.push({ body: await request.json(), headers: request.headers });
      const r = responses[Math.min(i, responses.length - 1)];
      i++;
      return r();
    }),
  );
}
const ok = () => HttpResponse.json({ id: "email_123" });
const err = (status: number, name?: string) => () =>
  HttpResponse.json({ name, message: "x" }, { status });

function input(over: Partial<Parameters<typeof sendTemplatedEmail>[0]> = {}) {
  return { kind: "verify" as const, to: ADDR, userName: "Kid", actionUrl: URL_, token: TOKEN, ...over };
}

let errSpy: ReturnType<typeof vi.spyOn>;
let warnSpy: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  captured = [];
  vi.stubEnv("RESEND_API_KEY", "test-key");
  vi.stubEnv("BETTER_AUTH_SECRET", "test-secret-test-secret-test-secret-0123456789");
  prismaMock.$queryRaw.mockReset();
  prismaMock.$queryRaw.mockResolvedValue([{ count: 1 }]);
  errSpy = vi.spyOn(console, "error").mockImplementation(() => {});
  warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
});

afterEach(() => {
  const logged = JSON.stringify([...errSpy.mock.calls, ...warnSpy.mock.calls]);
  for (const s of ["test-key", ADDR, URL_, TOKEN]) expect(logged).not.toContain(s);
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("sendTemplatedEmail payload", () => {
  it("pins the exact payload and headers for verify", async () => {
    respondWith(ok);
    const r = await sendTemplatedEmail(input());
    expect(r).toEqual({ ok: true, id: "email_123" });
    expect(captured).toHaveLength(1);
    expect(captured[0].body).toEqual({
      from: EMAIL_FROM,
      to: [ADDR],
      template: { id: "verify-email", variables: { user_name: "Kid", action_url: URL_ } },
    });
    const h = captured[0].headers;
    expect(h.get("authorization")).toBe("Bearer test-key");
    expect(h.get("content-type")).toBe("application/json");
    const idem = h.get("idempotency-key") ?? "";
    expect(idem).toMatch(/^(verify|reset)\/[0-9a-f]{40}$/);
    expect(idem).not.toContain(TOKEN);
  });

  it("uses reset-password alias for reset", async () => {
    respondWith(ok);
    await sendTemplatedEmail(input({ kind: "reset" }));
    expect((captured[0].body as { template: { id: string } }).template.id).toBe("reset-password");
    expect(captured[0].headers.get("idempotency-key")).toMatch(/^reset\//);
  });

  it("idempotency key is stable per kind+token and differs by token", async () => {
    respondWith(ok);
    await sendTemplatedEmail(input());
    await sendTemplatedEmail(input());
    await sendTemplatedEmail(input({ token: "other-token" }));
    const k = captured.map((c) => c.headers.get("idempotency-key"));
    expect(k[0]).toBe(k[1]);
    expect(k[0]).not.toBe(k[2]);
  });
});

describe("sendTemplatedEmail errors", () => {
  it.each([
    [429, "rate_limit_exceeded", "rate_limited"],
    [429, "daily_quota_exceeded", "quota"],
    [429, "monthly_quota_exceeded", "quota"],
    [400, "validation_error", "invalid"],
    [422, "validation_error", "invalid"],
    [401, "restricted_api_key", "auth"],
    [403, "invalid_from_address", "auth"],
    [409, "invalid_idempotent_request", "provider"],
  ])("maps %i %s to %s without retry", async (status, name, reason) => {
    respondWith(err(status, name));
    expect(await sendTemplatedEmail(input())).toEqual({ ok: false, reason });
    expect(captured).toHaveLength(1);
  });

  it("retries a 5xx once with the same idempotency key then fails", async () => {
    respondWith(err(500, "application_error"));
    expect(await sendTemplatedEmail(input())).toEqual({ ok: false, reason: "provider" });
    expect(captured).toHaveLength(2);
    expect(captured[0].headers.get("idempotency-key")).toBe(
      captured[1].headers.get("idempotency-key"),
    );
  });

  it("succeeds when 503 is followed by 200", async () => {
    respondWith(err(503, "service_unavailable"), ok);
    expect(await sendTemplatedEmail(input())).toEqual({ ok: true, id: "email_123" });
    expect(captured).toHaveLength(2);
  });

  it("reports network after two thrown fetches", async () => {
    server.use(http.post("https://api.resend.com/emails", () => HttpResponse.error()));
    expect(await sendTemplatedEmail(input())).toEqual({ ok: false, reason: "network" });
  });

  it.each(["", "   "])("missing key %j -> missing_key with zero requests", async (k) => {
    vi.stubEnv("RESEND_API_KEY", k);
    respondWith(ok);
    expect(await sendTemplatedEmail(input())).toEqual({ ok: false, reason: "missing_key" });
    expect(captured).toHaveLength(0);
  });

  it.each([
    ["bad to", { to: "not-an-email" }],
    ["js url", { actionUrl: "javascript:alert(1)" }],
    ["garbage url", { actionUrl: "nope" }],
  ])("%s -> invalid with zero requests", async (_n, over) => {
    respondWith(ok);
    expect(await sendTemplatedEmail(input(over))).toEqual({ ok: false, reason: "invalid" });
    expect(captured).toHaveLength(0);
  });
});

describe("escapeUserName", () => {
  it("escapes html", () => {
    expect(escapeUserName(`<a href="x">&'</a>`)).toBe(
      "&lt;a href=&quot;x&quot;&gt;&amp;&#39;&lt;/a&gt;",
    );
  });
  it("strips control chars, trims, caps at 80 before escaping", () => {
    expect(escapeUserName("  Ki\u0000\nd  ")).toBe("Kid");
    expect(escapeUserName("a".repeat(100))).toBe("a".repeat(80));
    expect(escapeUserName("&".repeat(100))).toBe("&amp;".repeat(80));
  });
  it("falls back to there", () => {
    for (const v of [null, undefined, "", "   ", "\u0001"]) expect(escapeUserName(v)).toBe("there");
  });
});

describe("withVerifyCallback", () => {
  it("sets callbackURL and keeps token", () => {
    const u = new URL(withVerifyCallback(URL_));
    expect(u.searchParams.get("callbackURL")).toBe("/verify/complete");
    expect(u.searchParams.get("token")).toBe("tok-abc");
    expect(withVerifyCallback(URL_)).toContain("callbackURL=%2Fverify%2Fcomplete");
  });
  it("overwrites a hostile callbackURL", () => {
    const u = new URL(withVerifyCallback(`${URL_}&callbackURL=https%3A%2F%2Fevil.example`));
    expect(u.searchParams.getAll("callbackURL")).toEqual(["/verify/complete"]);
  });
});

describe("recipient cap", () => {
  it("blocks over the cap with zero requests", async () => {
    prismaMock.$queryRaw.mockResolvedValue([{ count: 4 }]);
    respondWith(ok);
    expect(await sendTemplatedEmail(input())).toEqual({ ok: false, reason: "capped" });
    expect(captured).toHaveLength(0);
  });

  it("allows at the cap", async () => {
    prismaMock.$queryRaw.mockResolvedValue([{ count: 3 }]);
    respondWith(ok);
    expect((await sendTemplatedEmail(input())).ok).toBe(true);
  });

  it("keys are normalized HMACs and never carry the raw address", async () => {
    expect(recipientCapKey("Kid@Example.com ")).toBe(recipientCapKey(ADDR));
    expect(recipientCapKey(ADDR)).toMatch(/^email\|[0-9a-f]{32}$/);
    await consumeRecipientCap(ADDR);
    const args = prismaMock.$queryRaw.mock.calls[0];
    expect(JSON.stringify(args, (_k, v) => (typeof v === "bigint" ? v.toString() : v))).not.toContain(
      "example.com",
    );
  });

  it("fails open and logs a bare message when the query rejects", async () => {
    prismaMock.$queryRaw.mockRejectedValue(new Error(`boom ${ADDR}`));
    respondWith(ok);
    expect((await sendTemplatedEmail(input())).ok).toBe(true);
    expect(errSpy).toHaveBeenCalledWith("[email] recipient cap unavailable");
  });

  it("never keys with an empty secret: a missing BETTER_AUTH_SECRET throws, and the cap fails open", async () => {
    vi.stubEnv("BETTER_AUTH_SECRET", "");
    expect(() => recipientCapKey(ADDR)).toThrow("BETTER_AUTH_SECRET is not set");
    respondWith(ok);
    expect((await sendTemplatedEmail(input())).ok).toBe(true);
    expect(prismaMock.$queryRaw).not.toHaveBeenCalled();
    expect(errSpy).toHaveBeenCalledWith("[email] recipient cap unavailable");
  });
});

describe("sendAuthEmail", () => {
  const data = { user: { email: ADDR, name: "<b>Kid</b>" }, url: URL_, token: TOKEN };

  it("throws RESEND_API_KEY is not set when missing", async () => {
    vi.stubEnv("RESEND_API_KEY", "");
    await expect(sendAuthEmail("verify", data)).rejects.toThrow("RESEND_API_KEY is not set");
  });

  it("resolves quietly when capped", async () => {
    prismaMock.$queryRaw.mockResolvedValue([{ count: 9 }]);
    respondWith(ok);
    await expect(sendAuthEmail("reset", data)).resolves.toBeUndefined();
    expect(captured).toHaveLength(0);
  });

  it("throws a sanitized error on provider failure", async () => {
    respondWith(err(500, "application_error"));
    let msg = "";
    try {
      await sendAuthEmail("reset", data);
    } catch (e) {
      msg = (e as Error).message;
    }
    expect(msg).toBe("Email send failed: provider");
    for (const s of [ADDR, URL_, TOKEN, "test-key"]) expect(msg).not.toContain(s);
  });

  it("verify forces the callback and escapes the name; reset keeps the url", async () => {
    respondWith(ok);
    await sendAuthEmail("verify", data);
    await sendAuthEmail("reset", { ...data, token: "t2" });
    type B = { template: { variables: { user_name: string; action_url: string } } };
    const v = (captured[0].body as B).template.variables;
    expect(new URL(v.action_url).searchParams.get("callbackURL")).toBe("/verify/complete");
    expect(v.user_name).toBe("&lt;b&gt;Kid&lt;/b&gt;");
    expect((captured[1].body as B).template.variables.action_url).toBe(URL_);
  });
});

describe("invite email (D-29..D-32)", () => {
  const INVITE_TOKEN = "invite-token-uuid";

  it("inviteSignupUrl uses the production host in production", () => {
    vi.stubEnv("VERCEL_ENV", "production");
    expect(inviteSignupUrl(INVITE_TOKEN)).toBe(
      "https://thehudsonfam.com/signup?token=invite-token-uuid",
    );
  });

  it("inviteSignupUrl uses the preview's own host on a preview", () => {
    vi.stubEnv("VERCEL_ENV", "preview");
    vi.stubEnv("VERCEL_BRANCH_URL", "hudsonfam-git-branch-team.vercel.app");
    expect(inviteSignupUrl(INVITE_TOKEN)).toBe(
      "https://hudsonfam-git-branch-team.vercel.app/signup?token=invite-token-uuid",
    );
  });

  it("inviteSignupUrl is null when no origin is known", () => {
    vi.stubEnv("VERCEL_ENV", "");
    vi.stubEnv("BETTER_AUTH_URL", "");
    expect(inviteSignupUrl(INVITE_TOKEN)).toBeNull();
  });

  it("sends the invite template with an empty name and returns true", async () => {
    respondWith(ok);
    const url = "https://thehudsonfam.com/signup?token=invite-token-uuid";
    expect(await sendInviteEmail(ADDR, url, INVITE_TOKEN)).toBe(true);
    expect(captured).toHaveLength(1);
    expect(captured[0].body).toEqual({
      from: EMAIL_FROM,
      to: [ADDR],
      template: { id: "invite", variables: { user_name: "there", action_url: url } },
    });
    expect(captured[0].headers.get("idempotency-key")).toMatch(/^invite\//);
  });

  it("returns false and warns without sending when the address is capped (D-32)", async () => {
    respondWith(ok);
    prismaMock.$queryRaw.mockResolvedValue([{ count: 4 }]);
    expect(await sendInviteEmail(ADDR, "https://thehudsonfam.com/signup?token=t", "t")).toBe(false);
    expect(captured).toHaveLength(0);
    expect(warnSpy).toHaveBeenCalledWith("[email] recipient cap reached", { kind: "invite" });
  });

  it("returns false and logs the reason when Resend fails, never throwing", async () => {
    respondWith(err(500));
    expect(await sendInviteEmail(ADDR, "https://thehudsonfam.com/signup?token=t", "t")).toBe(false);
    expect(errSpy).toHaveBeenCalledWith("[email] send failed", { kind: "invite", reason: "provider" });
  });

  it("returns false when the API key is missing", async () => {
    vi.stubEnv("RESEND_API_KEY", "");
    expect(await sendInviteEmail(ADDR, "https://thehudsonfam.com/signup?token=t", "t")).toBe(false);
    expect(errSpy).toHaveBeenCalledWith("[email] send failed", { kind: "invite", reason: "missing_key" });
  });
});
