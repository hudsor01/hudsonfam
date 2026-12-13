import { http, HttpResponse, type RequestHandler } from "msw";

/**
 * MSW request handlers.
 *
 * The previous handlers (Prometheus / Sonarr / Radarr / Jellyfin / n8n /
 * Grafana) mocked the homelab-monitoring dashboard, which was removed in
 * Phase 30 (cloud re-platform).
 *
 * Resend guard: setup.ts loads .env.local, which holds a real RESEND_API_KEY.
 * This default handler guarantees no test ever sends real email; tests that
 * exercise the transport override it with `server.use(...)`.
 */
export const handlers: RequestHandler[] = [
  http.post("https://api.resend.com/emails", () =>
    HttpResponse.json(
      { name: "unmocked_in_tests", message: "Resend is not reachable from tests" },
      { status: 500 },
    ),
  ),
];
