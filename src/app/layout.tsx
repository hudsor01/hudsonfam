import type { Metadata } from "next";
import "@/styles/globals.css";
import { Providers } from "@/components/providers";
import { sharePreview } from "@/lib/share-preview";
import { SITE_URL } from "@/lib/site";

export const metadata: Metadata = {
  title: {
    default: "The Hudson Family",
    template: "%s | The Hudson Family",
  },
  description: "Photos and memories from our corner of the world",
  metadataBase: new URL(SITE_URL),
  // Every page without its own preview (sign-in pages) shows the home page's.
  ...sharePreview({
    title: "The Hudson Family",
    description: "Photos and memories from our corner of the world",
    path: "",
    image: "home",
  }),
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className="bg-background text-foreground font-sans antialiased min-h-screen">
        <Providers>
          {children}
        </Providers>
      </body>
    </html>
  );
}
