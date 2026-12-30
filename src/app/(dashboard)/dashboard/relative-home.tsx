import Link from "next/link";
import { BookOpen, Heart, Image as Pictures, ImagePlus, MessageCircle, TreeDeciduous } from "lucide-react";
import prisma from "@/lib/prisma";
import { NOT_DELETED, WAITING_PHOTO } from "@/lib/soft-delete";
import { plural } from "@/lib/utils";

const ACTION =
  "flex min-h-16 items-center gap-4 rounded-lg border border-border bg-card p-4 transition-colors hover:border-primary outline-none focus-visible:ring-2 focus-visible:ring-ring";

const LOOK = [
  { href: "/richard-hudson-sr", text: "In Memory", icon: Heart },
  { href: "/family-tree", text: "Hudson Family Tree", icon: TreeDeciduous },
  { href: "/photos", text: "Family photos", icon: Pictures },
  { href: "/recipes", text: "Family recipes", icon: BookOpen },
];

/** Where a relative lands after signing in: what they can do here, in plain words. */
export async function RelativeHome({ userId, name }: { userId: string; name: string }) {
  const first = name.trim().split(/\s+/)[0];
  const [total, waiting] = await Promise.all([
    prisma.photo.count({ where: { uploadedById: userId, ...NOT_DELETED } }),
    prisma.photo.count({ where: { uploadedById: userId, ...WAITING_PHOTO } }),
  ]);

  const todo = [
    {
      href: "/dashboard/photos/upload",
      icon: ImagePlus,
      title: "Add photos",
      text: "Choose photos from your phone or computer.",
    },
    ...(total > 0
      ? [
          {
            href: "/dashboard/photos",
            icon: Pictures,
            title: "See your photos",
            text:
              waiting > 0
                ? `${plural(waiting, "photo")} waiting for approval. You can say who is in them, when and where.`
                : `${plural(total, "photo")} on the site.`,
          },
        ]
      : []),
    {
      href: "/share",
      icon: MessageCircle,
      title: "Share a memory",
      text: "Write down a story you'd like the family to know.",
    },
  ];

  return (
    <div className="max-w-2xl">
      <h1 className="font-serif text-3xl text-foreground text-balance break-words">{first ? `Welcome, ${first}` : "Welcome"}</h1>
      <p className="mt-2 text-muted-foreground">
        You can add photos and memories to the family&apos;s website from here. Richard looks at each one before it
        appears on the site.
      </p>

      <h2 className="mt-8 font-serif text-xl text-foreground">What you can do</h2>
      <ul className="mt-3 grid gap-3">
        {todo.map(({ href, icon: Icon, title, text }) => (
          <li key={href}>
            <Link href={href} className={ACTION}>
              <Icon className="size-6 shrink-0 text-primary" aria-hidden="true" />
              <span>
                <span className="block font-medium text-foreground">{title}</span>
                <span className="block text-sm text-muted-foreground">{text}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>

      <h2 className="mt-8 font-serif text-xl text-foreground">Look around</h2>
      <ul className="mt-3 grid gap-3 sm:grid-cols-2">
        {LOOK.map(({ href, icon: Icon, text }) => (
          <li key={href}>
            <Link href={href} className={ACTION}>
              <Icon className="size-5 shrink-0 text-primary" aria-hidden="true" />
              <span className="text-foreground">{text}</span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
