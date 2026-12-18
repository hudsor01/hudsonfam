import { NextResponse } from "next/server";
import { PUBLIC_IMAGE_HEADERS } from "@/lib/image-cache";
import { MUTED, TEXT_DIM } from "@/lib/theme-tokens";

// D-04: excluded from indexing (robots also disallows
// /api/images/placeholder/ in 44-09). D-10: bounded cache, not immutable.

// SEC-01: the placeholder is a constant. GET takes no arguments, so the
// request and [id] path param can never reach the markup and nothing
// attacker-controlled can be reflected same-origin.
// Fills come from the token mirror (--muted rect, --text-dim glyph): an SVG
// served as an image cannot read CSS variables.
const PLACEHOLDER_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400" viewBox="0 0 400 400">
    <rect width="400" height="400" fill="${MUTED}"/>
    <text x="200" y="200" font-family="Georgia, serif" font-size="64" fill="${TEXT_DIM}" text-anchor="middle" dominant-baseline="central" opacity="0.3">HF</text>
  </svg>`;

export async function GET() {
  return new NextResponse(PLACEHOLDER_SVG, {
    headers: {
      "Content-Type": "image/svg+xml",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy":
        "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; sandbox",
      ...PUBLIC_IMAGE_HEADERS,
      "X-Robots-Tag": "noindex",
    },
  });
}
