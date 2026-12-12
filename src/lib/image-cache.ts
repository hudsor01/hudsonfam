// Cache header sets for /api/images (SEC-02, D-10, D-11, D-04).
//
// Published photos: browser 300 s + Vercel CDN 3300 s, so a delete or
// unpublish is visible within about an hour at worst. No immutable and no
// stale-while-revalidate. Vercel consumes Vercel-CDN-Cache-Control and does
// not forward it to the client.
export const PUBLIC_IMAGE_HEADERS = {
  "Cache-Control": "public, max-age=300",
  "Vercel-CDN-Cache-Control": "public, max-age=3300",
} as const;

// Unpublished photos served to a session: never stored by shared caches,
// never indexed (D-11, D-04). Deliberately no CDN cache headers.
export const AUTH_IMAGE_HEADERS = {
  "Cache-Control": "private, no-store",
  "X-Robots-Tag": "noindex",
} as const;

// Errors and redirects must never be cached.
export const NO_STORE_HEADERS = {
  "Cache-Control": "no-store",
} as const;
