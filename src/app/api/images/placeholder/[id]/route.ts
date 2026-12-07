import { NextResponse } from "next/server";

// SEC-01: the placeholder is a constant. GET takes no arguments, so the
// request and [id] path param can never reach the markup and nothing
// attacker-controlled can be reflected same-origin.
// Hex values mirror globals.css --muted (fill) and --text-dim (glyph): an SVG
// served as an image cannot read CSS variables.
const PLACEHOLDER_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400" viewBox="0 0 400 400">
    <rect width="400" height="400" fill="#f0e7d6"/>
    <text x="200" y="200" font-family="Georgia, serif" font-size="64" fill="#9a8c7c" text-anchor="middle" dominant-baseline="central" opacity="0.3">HF</text>
  </svg>`;

export async function GET() {
  return new NextResponse(PLACEHOLDER_SVG, {
    headers: {
      "Content-Type": "image/svg+xml",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy":
        "default-src 'none'; style-src 'unsafe-inline'; sandbox",
      "Cache-Control": "public, max-age=31536000, immutable",
    },
  });
}
