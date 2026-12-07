import { ImageResponse } from "next/og";

export const size = { width: 32, height: 32 };
export const contentType = "image/png";

// Favicon mirrors the in-app logo tile (terracotta tile, light "H"). next/og
// (Satori) cannot resolve CSS variables, so these hex values are copied from
// globals.css :root and must be kept in sync: --primary, --primary-foreground.
const PRIMARY = "#c0673f";
const PRIMARY_FOREGROUND = "#fffdf8";

export default function Icon() {
  return new ImageResponse(
    (
      <div
        style={{
          background: PRIMARY,
          width: 32,
          height: 32,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          borderRadius: 6,
        }}
      >
        <span style={{ color: PRIMARY_FOREGROUND, fontSize: 20, fontWeight: 700 }}>
          H
        </span>
      </div>
    ),
    { ...size }
  );
}
