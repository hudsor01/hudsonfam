import { Suspense } from "react";
import Link from "next/link";
import { MobileNav } from "@/components/public/mobile-nav";
import { NavLink } from "@/components/public/nav-link";
import { UserNav } from "@/components/public/user-nav";
import { CopyrightYear } from "@/components/public/copyright-year";
import { MenuProvider } from "@/components/public/menu-provider";
import { MenuIndicator } from "@/components/public/menu-indicator";
import { cn } from "@/lib/utils";

// `short` is for the desktop bar, which has no room for the whole label.
const navLinks: { href: string; label: string; short?: string }[] = [
  { href: "/", label: "Home" },
  { href: "/recipes", label: "Recipes" },
  { href: "/photos", label: "Photos" },
  { href: "/richard-hudson-sr", label: "In Memory" },
  { href: "/family-tree", label: "Hudson Family Tree" },
  { href: "/share", label: "Share a photo or memory", short: "Share" },
];

// The bar is full at tablet width, and the site name beside it leads home too.
const HOME = "hidden lg:block";

export default function PublicLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen flex flex-col">
      <nav className="border-b border-border ps-5 pe-5 sm:ps-7 sm:pe-7 py-5 flex items-center justify-between relative">
        <Link href="/" className="flex items-center gap-2.5">
          <div className="size-8 rounded-md bg-primary flex items-center justify-center text-primary-foreground text-sm font-bold">
            H
          </div>
          <span className="text-foreground text-[15px] font-medium tracking-wide">
            THE HUDSON FAMILY
          </span>
        </Link>

        {/* Desktop nav — NavLink calls usePathname() (dynamic). Suspense keeps the
            static shell from blocking on dynamic routes (e.g. /photos/[album]). */}
        <div className="hidden md:flex items-center gap-4 lg:gap-6 whitespace-nowrap text-sm tracking-wide">
          <Suspense fallback={
            navLinks.map((link) => (
              <span
                key={link.href}
                className={cn("text-muted-foreground transition-colors contrast-more:underline", link.href === "/" && HOME)}
              >
                {link.short ?? link.label}
              </span>
            ))
          }>
            {navLinks.map((link) => (
              <div key={link.href} className={link.href === "/" ? HOME : undefined}>
                <NavLink href={link.href}>{link.short ?? link.label}</NavLink>
              </div>
            ))}
          </Suspense>
          <UserNav />
        </div>

        {/* Mobile nav — uses usePathname(), which is dynamic for param routes
            (e.g. /photos/[album]). Suspense keeps it from blocking the layout's
            static shell under Cache Components. */}
        <Suspense
          fallback={
            <div className="md:hidden flex items-center gap-1" aria-hidden>
              {/* Theme-toggle silhouette — keeps the control affordance visible
                  during the suspended frame without re-implementing the toggle. */}
              <div className="size-9" />
              {/* Static hamburger glyph mirroring MobileNav's SheetTrigger so the
                  menu affordance does not vanish while usePathname resolves. */}
              <div className="p-2 -mr-2 text-muted-foreground">
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  className="h-5 w-5"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth={2}
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M4 6h16M4 12h16M4 18h16"
                  />
                </svg>
              </div>
            </div>
          }
        >
          <MobileNav links={navLinks} />
        </Suspense>
      </nav>

      <MenuProvider>
        <main className="flex-1">{children}</main>
        <MenuIndicator />
      </MenuProvider>

      <footer className="border-t border-border px-5 sm:px-7 py-4 flex flex-col sm:flex-row items-center justify-between gap-1 text-xs text-muted-foreground">
        <span>&copy; <CopyrightYear /> The Hudson Family. All rights reserved.</span>
        <span>
          Built by{" "}
          <a
            href="https://hudsondigitalsolutions.com"
            target="_blank"
            rel="noopener noreferrer"
            className="underline underline-offset-2 hover:text-foreground transition-colors"
          >
            Hudson Digital Solutions
          </a>
        </span>
      </footer>
    </div>
  );
}
