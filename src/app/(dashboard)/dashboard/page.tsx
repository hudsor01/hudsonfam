import Link from "next/link";
import Image from "next/image";
import prisma from "@/lib/prisma";
import { connection } from "next/server";
import { requireRole } from "@/lib/session";
import { actorFromSession } from "@/lib/permissions";
import { waitingCount } from "@/lib/shared-items";
import { PUBLIC_PHOTO } from "@/lib/soft-delete";
import { Card } from "@/components/ui/card";
import { SectionHeader } from "@/components/ui/section-header";
import { CollapsibleCard } from "@/components/dashboard/collapsible-card";
import { RelativeHome } from "./relative-home";

export default async function DashboardPage() {
  await connection();
  // AUTHZ-07: own check; the layout's check runs inside Suspense, concurrently with this page.
  const session = await requireRole(["owner", "admin", "member"]);
  const actor = actorFromSession(session);
  if (actor.role === "member") return <RelativeHome userId={actor.id} name={session.user.name} />;
  const isOwner = actor.role === "owner";
  const [photoCount, collectionCount, recentPhotos, waiting] = await Promise.all([
    prisma.photo.count({ where: PUBLIC_PHOTO }),
    prisma.collection.count({ where: { kind: "album" } }),
    prisma.photo.findMany({
      where: PUBLIC_PHOTO,
      orderBy: { createdAt: "desc" },
      take: 4,
      select: { id: true, title: true },
    }),
    isOwner ? waitingCount() : 0,
  ]);

  const stats = [
    { label: "Photos", value: photoCount, href: "/dashboard/photos" },
    { label: "Collections", value: collectionCount, href: "/dashboard/photos/albums" },
  ];

  return (
    <div>
      <SectionHeader
        title="Dashboard"
        subtitle="Manage family content"
      />

      {waiting > 0 && (
        <Link
          href="/dashboard/shared"
          className="mt-6 flex min-h-12 items-center justify-between gap-4 rounded-lg border border-primary/40 bg-card px-4 py-3 text-sm font-medium text-foreground transition-colors hover:border-primary"
        >
          {waiting === 1 ? "1 thing is" : `${waiting} things are`} waiting for you to look at
          <span className="shrink-0 text-primary">Look now &rarr;</span>
        </Link>
      )}

      {/* Stats grid */}
      <div className="@container grid grid-cols-2 gap-4 mt-6">
        {stats.map((stat) => (
          <a key={stat.label} href={stat.href}>
            <Card hover padding="md" className="text-center">
              <div className="text-xl @sm:text-2xl font-semibold text-primary">
                {stat.value}
              </div>
              <div className="text-xs text-muted-foreground mt-1 uppercase tracking-wider">
                {stat.label}
              </div>
            </Card>
          </a>
        ))}
      </div>

      {/* Quick actions */}
      <div className="mt-8">
        <h2 className="text-xs font-sans font-semibold tracking-[3px] text-primary uppercase mb-4">
          Quick Actions
        </h2>
        <div className="flex flex-wrap gap-3">
          <a
            href="/dashboard/photos/upload"
            className="inline-flex items-center gap-2 bg-card border border-border text-foreground px-4 py-2 rounded-lg text-sm font-medium hover:border-primary/30 transition-colors"
          >
            Upload Photos
          </a>
          <Link
            href="/dashboard/photos/albums/new"
            className="inline-flex items-center gap-2 bg-card border border-border text-foreground px-4 py-2 rounded-lg text-sm font-medium hover:border-primary/30 transition-colors"
          >
            New Collection
          </Link>
        </div>
      </div>

      {/* Recent activity */}
      <div className="mt-8">
        <CollapsibleCard title="Recent Photos">
          <div>
            {recentPhotos.length === 0 ? (
              <div className="px-5 py-8 text-center">
                <p className="text-sm font-medium text-foreground">No photos yet</p>
                <p className="text-xs text-muted-foreground mt-1">
                  Upload your first photo to get started.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-4 gap-1.5 p-3">
                {recentPhotos.map((photo) => (
                  <a
                    key={photo.id}
                    href="/dashboard/photos"
                    className="@container aspect-square rounded-md overflow-hidden bg-background block"
                  >
                    <Image
                      src={`/api/images/${photo.id}?size=thumbnail`}
                      alt={photo.title ?? "Photo"}
                      width={200}
                      height={200}
                      loading="eager"
                      className="w-full h-full photo-crop hover:opacity-80 transition-opacity"
                      unoptimized
                    />
                  </a>
                ))}
              </div>
            )}
          </div>
        </CollapsibleCard>
      </div>
    </div>
  );
}
