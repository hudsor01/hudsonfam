import { Suspense } from "react";
import type { Metadata } from "next";
import { connection } from "next/server";
import { requireRole } from "@/lib/session";
import { SidebarProvider, SidebarInset, SidebarTrigger } from "@/components/ui/sidebar";
import { AppSidebar } from "@/components/dashboard/app-sidebar";

// D-05: dashboard pages are never indexed.
export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // The authed shell does an uncached session lookup (requireRole), which under
  // Cache Components must sit inside a <Suspense> boundary so it doesn't block
  // the route's static shell. Auth still runs server-side before any protected
  // content is rendered (it's awaited inside DashboardShell).
  return (
    <Suspense fallback={<div className="min-h-screen bg-background" />}>
      <DashboardShell>{children}</DashboardShell>
    </Suspense>
  );
}

async function DashboardShell({ children }: { children: React.ReactNode }) {
  await connection();
  const session = await requireRole(["owner", "admin", "member"]);
  const userName = session.user.name || session.user.email;
  const userEmail = session.user.email;
  const userRole = (session.user as { role?: string }).role || "member";

  const navLinks =
    userRole === "member"
      ? [
          { href: "/dashboard", label: "Welcome" },
          { href: "/dashboard/photos/upload", label: "Add photos" },
          { href: "/dashboard/photos", label: "Your photos" },
          { href: "/family-tree", label: "Hudson Family Tree" },
        ]
      : [
          { href: "/dashboard", label: "Overview" },
          { href: "/dashboard/photos", label: "Photos" },
          { href: "/family-tree", label: "Hudson Family Tree" },
        ];

  if (userRole === "owner") {
    navLinks.push({ href: "/dashboard/shared", label: "Shared" });
    navLinks.push({ href: "/dashboard/members", label: "Members" });
    navLinks.push({ href: "/dashboard/memorial", label: "Memorial" });
  }

  return (
    <SidebarProvider>
      <AppSidebar navLinks={navLinks} userName={userName} userEmail={userEmail} userRole={userRole} />
      <SidebarInset>
        <header className="flex items-center gap-2 p-4 border-b border-border">
          <SidebarTrigger className="size-11 md:size-7" />
        </header>
        <div className="flex-1 p-6">{children}</div>
      </SidebarInset>
    </SidebarProvider>
  );
}
