// D-01 (DATA-07): the one canonical origin for every URL the site emits about
// itself (metadataBase, Open Graph, canonical, JSON-LD, sitemap, robots).
// www matches production, where the apex answers with a 308 to www.
//
// Deliberately NOT used for auth: src/lib/auth-origins.ts PRODUCTION_URL stays
// on the apex because that is the registered Google OAuth redirect origin.
//
// Plain constant (no "use server", no server-only) so metadata files, route
// handlers and client components can all import it.
export const SITE_URL = "https://www.thehudsonfam.com";
