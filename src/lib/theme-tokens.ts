// Literal mirrors of globals.css :root tokens for surfaces that cannot read CSS
// variables (next/og Satori favicon, standalone SVG responses). Pinned to
// globals.css by src/__tests__/lib/theme-tokens.test.ts. Never use these in
// components that can use Tailwind tokens.
export const PRIMARY = "#c0673f"; // --primary
export const PRIMARY_FOREGROUND = "#fffdf8"; // --primary-foreground
export const MUTED = "#f0e7d6"; // --muted
export const TEXT_DIM = "#9a8c7c"; // --text-dim
