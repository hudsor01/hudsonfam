import type { Metadata } from "next";

// D-05: auth pages are client components, so noindex lives on the layout.
export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4">
      <div className="w-full max-w-sm">
        <div className="flex justify-center mb-8">
          <div className="flex items-center gap-2.5">
            <div className="size-10 rounded-lg bg-primary flex items-center justify-center text-primary-foreground text-lg font-bold">
              H
            </div>
            <span className="text-foreground text-lg font-medium tracking-wide">
              THE HUDSONS
            </span>
          </div>
        </div>
        <div className="bg-card border border-border rounded-xl p-6">
          {children}
        </div>
        <p className="text-center text-xs text-muted-foreground mt-6">
          Built by{" "}
          <a
            href="https://hudsondigitalsolutions.com"
            target="_blank"
            rel="noopener"
            className="underline underline-offset-2 hover:text-foreground transition-colors"
          >
            Hudson Digital Solutions
          </a>
        </p>
      </div>
    </div>
  );
}
