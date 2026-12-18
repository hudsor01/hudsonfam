import { ImageResponse } from "next/og";
import { PRIMARY, PRIMARY_FOREGROUND } from "@/lib/theme-tokens";

export const size = { width: 32, height: 32 };
export const contentType = "image/png";

// Favicon mirrors the in-app logo tile (terracotta tile, light "H"). Satori
// cannot resolve CSS variables, so the tile colors come from the pinned token mirror.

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
