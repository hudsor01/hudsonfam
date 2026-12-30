import { cache } from "react";
import { getPublicMemorialPhotos, getPublicMemories } from "@/lib/photo-queries";
import { connection } from "next/server";
import { Metadata } from "next";
import Link from "next/link";
import AlbumPhotoGrid from "@/components/public/album-photo-grid";
import { Memories } from "@/components/public/memories";
import { ShareLink } from "@/components/public/share-link";
import { MemorialPortrait } from "@/components/public/memorial-portrait";
import { personHref, MEMORIAL_ID } from "@/lib/family-tree/tree";
import type { PublicPhoto } from "@/lib/public-photo";
import { sharePreview } from "@/lib/share-preview";
import { SITE_URL } from "@/lib/site";

// Serialize JSON-LD for inline <script> injection. JSON.stringify does NOT
// escape "</script>" or the unicode line separators, so DB-sourced strings
// could otherwise break out of the script tag (XSS).
function safeJsonLd(data: unknown): string {
  return JSON.stringify(data)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}

const HIS_NAME = "Richard Hudson Sr.";

// cache() dedupes the query across generateMetadata() and the page render
// within a single request. The first photo is his portrait, so it is described
// by his name; the others keep their own descriptions.
const getMemorialPhotos = cache(async (): Promise<PublicPhoto[]> => {
  const photos = await getPublicMemorialPhotos();
  return photos.map((photo, i) => (i === 0 ? { ...photo, alt: HIS_NAME } : photo));
});

export async function generateMetadata(): Promise<Metadata> {
  // Request-time metadata, like the page body: the memorial reader is now a
  // cached function (DATA-08), which prerendering would otherwise fill at
  // build time with a database read.
  await connection();
  const [portrait] = await getMemorialPhotos();
  const title = "Richard Hudson Sr. — In Loving Memory";
  const { openGraph, twitter } = sharePreview({
    title,
    description:
      "A tribute to Richard Wayne Hudson Sr. — devoted father, grandfather, and family man. Celebrating his life and legacy.",
    path: "/richard-hudson-sr",
    image: portrait ? { photoId: portrait.id, alt: portrait.alt ?? HIS_NAME } : "home",
    type: "profile",
  });

  return {
    title,
    description:
      "Remembering Richard Wayne Hudson Sr. (1964–2025) — a devoted father, grandfather, and family man. A memorial tribute by the Hudson family in Dallas, Texas.",
    keywords: [
      "Richard Hudson",
      "Richard Hudson Sr",
      "Richard Hudson memorial",
      "Richard Hudson tribute",
      "Richard Hudson Sr memorial",
      "Hudson family",
      "in memory of Richard Hudson",
      "remembering Richard Hudson",
      "Richard Hudson Dallas",
      "Richard Hudson obituary",
      "Richard Hudson Sr tribute",
    ],
    alternates: {
      canonical: `${SITE_URL}/richard-hudson-sr`,
    },
    openGraph,
    twitter,
    robots: {
      index: true,
      follow: true,
      "max-snippet": -1,
      "max-image-preview": "large",
      "max-video-preview": -1,
    },
  };
}

// His children and their families.
const SURVIVORS: { name: string; detail?: string }[] = [
  { name: "Ashley & Fernando Govea", detail: "Alondra, Isabella & Domineek Govea" },
  { name: "Richard Hudson Jr. & Jirah Pigte" },
  { name: "Wendy & Levi Hilton", detail: "Lively & Landry Hilton" },
  { name: "Rick & Carmen Brown", detail: "Samantha & Emily Brown" },
  { name: "Tim & Kelley Brown", detail: "Jacob & Katelyn Brown" },
  { name: "Alicia Douglas", detail: "Shelby & Charleigh Douglas" },
];

// JSON-LD structured data for search engines.
function MemorialJsonLd() {
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Person",
    name: "Richard Hudson Sr.",
    alternateName: ["Richard Hudson", "Richard Wayne Hudson Sr.", "Richard Hudson Senior"],
    description:
      "Richard Wayne Hudson Sr. — a devoted father, grandfather, and family man whose life was defined by strength, perseverance, and deep love for his family.",
    url: `${SITE_URL}/richard-hudson-sr`,
    sameAs: [],
    familyName: "Hudson",
    givenName: "Richard",
    additionalName: "Wayne",
    honorificSuffix: "Sr.",
    birthDate: "1964-05-16",
    deathDate: "2025-12-28",
  };

  const webPageJsonLd = {
    "@context": "https://schema.org",
    "@type": "WebPage",
    name: "Richard Hudson Sr. — In Loving Memory",
    description:
      "Memorial tribute page celebrating the life of Richard Hudson Sr.",
    url: `${SITE_URL}/richard-hudson-sr`,
    isPartOf: {
      "@type": "WebSite",
      name: "The Hudson Family",
      url: SITE_URL,
    },
    about: { "@type": "Person", name: "Richard Hudson Sr." },
    mainEntity: { "@type": "Person", name: "Richard Hudson Sr." },
    breadcrumb: {
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Home", item: SITE_URL },
        { "@type": "ListItem", position: 2, name: "Richard Hudson Sr.", item: `${SITE_URL}/richard-hudson-sr` },
      ],
    },
  };

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLd(jsonLd) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLd(webPageJsonLd) }} />
    </>
  );
}

export default async function RichardHudsonSrMemorialPage() {
  await connection();
  const [photos, memories] = await Promise.all([getMemorialPhotos(), getPublicMemories("memorial")]);

  return (
    <article itemScope itemType="https://schema.org/WebPage">
      <MemorialJsonLd />

      {/* Breadcrumb */}
      <nav aria-label="Breadcrumb" className="max-w-5xl mx-auto px-6 sm:px-10 pt-4">
        <ol
          className="flex items-center gap-2 text-xs text-muted-foreground"
          itemScope
          itemType="https://schema.org/BreadcrumbList"
        >
          <li itemProp="itemListElement" itemScope itemType="https://schema.org/ListItem">
            <Link href="/" itemProp="item" className="hover:text-foreground transition-colors">
              <span itemProp="name">Home</span>
            </Link>
            <meta itemProp="position" content="1" />
          </li>
          <li className="text-border">/</li>
          <li itemProp="itemListElement" itemScope itemType="https://schema.org/ListItem">
            <span itemProp="name" className="text-gold">Richard Hudson Sr.</span>
            <meta itemProp="position" content="2" />
          </li>
        </ol>
      </nav>

      {/* Hero — portrait + name, side by side (stacks on mobile). The photo is
          a 3:4 portrait, so it's shown in full (no crop) rather than cropped
          into a banner. */}
      <header className="motion-safe:animate-fade-in-up max-w-5xl mx-auto px-6 sm:px-10 pt-8 sm:pt-12 pb-2">
        {photos.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-[300px_1fr] lg:grid-cols-[380px_1fr] gap-8 sm:gap-10 lg:gap-14 items-center">
            {/* Portrait — full photo, no crop */}
            <div className="relative w-full max-w-[320px] sm:max-w-none mx-auto aspect-[3/4] rounded-2xl overflow-hidden shadow-portrait ring-1 ring-border/60">
              <MemorialPortrait photos={photos} />
            </div>
            {/* Name */}
            <div className="text-center sm:text-left">
              <p className="text-xs tracking-[5px] uppercase text-gold font-sans mb-4">
                In Loving Memory
              </p>
              <h1
                className="font-serif text-4xl sm:text-5xl lg:text-6xl text-foreground font-normal leading-[1.05] text-balance"
                itemProp="name"
              >
                Richard Hudson Sr.
              </h1>
              <p className="mt-4 text-sm tracking-wide text-muted-foreground">
                May 16, 1964 &ndash; December 28, 2025
              </p>
            </div>
          </div>
        ) : (
          <div className="relative overflow-hidden">
            <div className="relative max-w-3xl mx-auto text-center px-5 py-16 sm:py-24">
              <div className="size-20 rounded-full bg-accent/10 border border-accent/20 flex items-center justify-center mx-auto mb-8">
                <span className="text-3xl font-serif text-gold">R</span>
              </div>
              <p className="text-xs tracking-[5px] text-gold uppercase mb-4 font-sans">
                In Loving Memory
              </p>
              <h1
                className="text-4xl sm:text-5xl lg:text-6xl font-serif text-foreground font-normal leading-tight mb-4 text-balance"
                itemProp="name"
              >
                Richard Hudson Sr.
              </h1>
              <p className="text-sm text-muted-foreground tracking-wide">
                May 16, 1964 &ndash; December 28, 2025
              </p>
            </div>
          </div>
        )}
      </header>

      {/* Body — obituary (left) + survivors card (right) */}
      <section className="max-w-5xl mx-auto px-6 sm:px-10 py-14 sm:py-20">
        <div className="grid grid-cols-1 lg:grid-cols-[1fr_340px] gap-12 lg:gap-14">
          {/* Obituary */}
          <div>
            <h2 className="text-xs font-sans font-semibold tracking-[4px] text-primary uppercase mb-7">
              About Richard Hudson Sr.
            </h2>
            <div className="space-y-4 text-pretty">
              <p
                className="text-foreground/90 italic text-base sm:text-lg leading-relaxed"
                itemProp="description"
              >
                A devoted father, grandfather, and family man, remembered for his
                strength, his perseverance, and the deep love he gave so freely to
                his family.
              </p>
              <p className="text-muted-foreground leading-relaxed">
                Richard Wayne Hudson Sr., age 61, passed away on December 28, 2025,
                surrounded by love. Though our hearts are heavy with grief, we are
                thankful for the life he lived, the love he gave, and the memories
                that will forever remain with those who knew him.
              </p>
              <p className="text-muted-foreground leading-relaxed">
                Richard was a devoted father, grandfather, and family man whose life
                was defined by strength, perseverance, and deep love for his family.
                He faced life with resilience and courage, and even in difficult
                seasons, his love for those around him never wavered. He had a way of
                making his presence known—not loudly, but steadily—and his family
                always knew they could count on him.
              </p>
              <p className="text-muted-foreground leading-relaxed">
                Above all else, Richard loved his children and grandchildren with his
                whole heart. He was immensely proud of his family and found his
                greatest joy in watching them grow, succeed, and become who they were
                meant to be. His grandchildren were his pride and joy, and the love he
                poured into them will continue to live on through their lives.
              </p>
              <p className="text-muted-foreground leading-relaxed">
                In addition to his children and grandchildren, he is survived by his
                brothers and sisters: Jack and Vonda Hutchings, Greg and Belinda
                Luther, Ernie Hudson, and Carol and Mohammed Rahmani. He is also
                survived by his girlfriend, Sheri Davis, and her daughter, Trinity
                Dutton.
              </p>
              <p className="text-muted-foreground leading-relaxed">
                Richard will be remembered for his strength, his heart for family, and
                the love he gave so freely. His legacy is one of devotion, resilience,
                and unconditional love—a legacy that will continue through each of his
                children and grandchildren. While we mourn his passing, we find peace
                and hope in knowing he is now whole, healed, and resting in eternal
                peace.
              </p>
            </div>
          </div>

          {/* Survived by his children */}
          <aside>
            <div className="lg:sticky lg:top-8 bg-card border border-border rounded-2xl p-6 shadow-panel">
              <h2 className="text-xs font-sans font-semibold tracking-[4px] text-primary uppercase mb-5">
                Survived by his children
              </h2>
              <ul className="space-y-3.5">
                {SURVIVORS.map((s) => (
                  <li
                    key={s.name}
                    className="border-l-2 border-accent/40 pl-4 text-sm leading-relaxed"
                  >
                    <span className="text-foreground font-medium">{s.name}</span>
                    {s.detail && (
                      <span className="text-muted-foreground"> — {s.detail}</span>
                    )}
                  </li>
                ))}
              </ul>
              <Link
                href={personHref(MEMORIAL_ID)}
                className="mt-6 inline-flex min-h-11 items-center text-sm text-primary hover:text-primary/80 transition-colors"
              >
                See him in the family tree &rarr;
              </Link>
            </div>
          </aside>
        </div>
      </section>

      {/* The portrait is already at the top; the viewer still includes it. */}
      {photos.length > 1 && (
        <section aria-labelledby="memorial-photos" className="max-w-5xl mx-auto px-6 sm:px-10 pb-14 sm:pb-20">
          <h2
            id="memorial-photos"
            className="text-xs font-sans font-semibold tracking-[4px] text-primary uppercase"
          >
            Photos
          </h2>
          <AlbumPhotoGrid photos={photos} from={1} />
        </section>
      )}

      <section aria-labelledby="memorial-memories" className="max-w-5xl mx-auto px-6 sm:px-10 pb-14 sm:pb-20">
        <h2
          id="memorial-memories"
          className="text-xs font-sans font-semibold tracking-[4px] text-primary uppercase"
        >
          Memories
        </h2>
        {memories.length > 0 && <Memories memories={memories} />}
        <p className="mt-5 mb-4 text-muted-foreground leading-relaxed">
          Do you have a photo of him, or a story to tell?
        </p>
        <ShareLink about="memorial" />
      </section>

      {/* Scripture — full-width band */}
      <section className="bg-accent/10 border-t border-border">
        <div className="max-w-3xl mx-auto px-6 py-14 sm:py-16 text-center">
          <p className="font-serif italic text-foreground text-xl sm:text-2xl leading-relaxed text-balance">
            &ldquo;He will wipe every tear from their eyes. There will be no more
            death or mourning or crying or pain, for the old order of things has
            passed away.&rdquo;
          </p>
          <p className="mt-5 text-xs tracking-[2px] uppercase text-primary font-semibold">
            Revelation 21:4
          </p>
        </div>
      </section>
    </article>
  );
}
