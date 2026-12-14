import { http, HttpResponse, type RequestHandler } from "msw";

/**
 * MSW request handlers.
 *
 * The previous handlers (Prometheus / Sonarr / Radarr / Jellyfin / n8n /
 * Grafana) mocked the homelab-monitoring dashboard, which was removed in
 * Phase 30 (cloud re-platform).
 *
 * Resend guard: setup.ts loads .env.local, which holds a real RESEND_API_KEY.
 * These default handlers answer every request to the Resend origin (including
 * happy-dom's CORS preflight), so no test ever reaches the real API; tests that
 * exercise the transport override them with `server.use(...)`.
 */
export const handlers: RequestHandler[] = [
  // happy-dom's fetch sends a CORS preflight before a credentialed JSON POST.
  // Answer it here so it never reaches the real API and the send itself lands
  // on the 500 guard below.
  http.options("https://api.resend.com/*", () =>
    new HttpResponse(null, {
      status: 204,
      headers: {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Methods": "*",
        "Access-Control-Allow-Headers": "*",
      },
    }),
  ),
  // Every other method and path on the Resend origin.
  http.all("https://api.resend.com/*", () =>
    HttpResponse.json(
      { name: "unmocked_in_tests", message: "Resend is not reachable from tests" },
      { status: 500 },
    ),
  ),
];
