"use client";

import { useMemo, useRef, useState } from "react";
import FamilyChart, {
  START_TRACK,
  START_VIEW,
  type ChartTrack,
  type View,
} from "@/components/family-tree/FamilyChart";
import DetailPanel from "@/components/family-tree/DetailPanel";
import { Input } from "@/components/ui/input";
import { lifespan, yearOf, type FamilyData } from "@/lib/family-tree/tree";
import { buildFamilyLayout, type FamilyLayout } from "@/lib/family-tree/family";

type Tab = "chart" | "people" | "about";

/** One generation above the entry the chart starts from: three with those below. */
const OPENING_DEPTH = 1;

/** The least depth, from `depth` up, that draws this person. */
function depthShowing(tree: FamilyData, id: string, depth: number): number {
  const { byId, topGen } = buildFamilyLayout(tree);
  if (!byId.has(id)) return depth;
  while (depth < topGen && !buildFamilyLayout(tree, depth).byId.has(id)) depth += 1;
  return depth;
}

export default function FamilyTree({
  tree,
  initialPerson,
  canEdit = false,
}: {
  tree: FamilyData;
  /** Opens on this person, for links from the editor. */
  initialPerson?: string;
  /** Shows a link from each person to their page in the editor. */
  canEdit?: boolean;
}) {
  const [tab, setTab] = useState<Tab>("chart");
  const [maxGen, setMaxGen] = useState(() =>
    initialPerson ? depthShowing(tree, initialPerson, OPENING_DEPTH) : OPENING_DEPTH,
  );
  const [selected, setSelected] = useState<string | null>(
    initialPerson && tree.people[initialPerson] ? initialPerson : null,
  );

  const [view, setView] = useState<View>(START_VIEW);
  const trackRef = useRef<ChartTrack>({ ...START_TRACK });

  const whole = useMemo(() => buildFamilyLayout(tree), [tree]);
  const shown = useMemo(
    () => (maxGen < whole.topGen ? buildFamilyLayout(tree, maxGen) : whole),
    [tree, whole, maxGen],
  );
  const stats = useMemo(() => {
    const all = whole.nodes;
    const years = all.map((n) => yearOf(n.person.birth)).filter(Boolean).map(Number);
    return {
      people: all.length,
      generations: whole.depths,
      earliest: Math.min(...years),
    };
  }, [whole]);

  // Someone beyond the chosen depth is not drawn, so go just deep enough.
  const select = (id: string) => {
    if (!shown.byId.has(id)) setMaxGen(depthShowing(tree, id, maxGen));
    setSelected(id);
  };

  // The panel belongs to someone on the chart, so it closes when they leave it.
  const changeDepth = (depth: number) => {
    setMaxGen(depth);
    if (selected && !buildFamilyLayout(tree, depth).byId.has(selected)) setSelected(null);
  };

  return (
    <div className="flex h-[calc(100dvh-var(--site-header)-var(--site-footer))] flex-col bg-canvas text-ink">
      <header className="flex shrink-0 flex-wrap items-center gap-x-4 gap-y-2 border-b border-line px-4 py-2">
        <div>
          <h1 className="text-[15px] font-semibold tracking-tight">
            The Hudson Family Tree
          </h1>
          <p className="text-xs text-muted-foreground">
            {stats.generations} generations · {stats.people} people · back to about{" "}
            {stats.earliest}
          </p>
        </div>

        <nav className="flex gap-0.5 rounded-lg bg-band p-0.5 text-[13px]">
          {(
            [
              ["chart", "Chart"],
              ["people", "People"],
              ["about", "Method"],
            ] as [Tab, string][]
          ).map(([k, label]) => (
            <button
              key={k}
              type="button"
              aria-pressed={tab === k}
              onClick={() => setTab(k)}
              className={`rounded-md px-3 py-1.5 text-[13px] font-medium transition ${
                tab === k
                  ? "bg-brand text-paper"
                  : "text-muted-foreground hover:text-ink"
              }`}
            >
              {label}
            </button>
          ))}
        </nav>

        {tab === "chart" && (
          <div className="ml-auto flex flex-wrap items-center gap-x-4 gap-y-1.5">
            <label className="flex items-center gap-2 text-xs text-muted-foreground">
              Depth
              <input
                type="range"
                min={1}
                max={whole.topGen}
                value={Math.min(maxGen, whole.topGen)}
                onChange={(e) => changeDepth(Number(e.target.value))}
                className="w-28 accent-brand"
              />
              <span className="w-16 tabular-nums text-muted-foreground">
                {shown.depths} gens
              </span>
            </label>
          </div>
        )}
      </header>

      <div className="flex min-h-0 flex-1">
        <div className="min-w-0 flex-1">
          {tab === "chart" && (
            <FamilyChart
              layout={shown}
              selectedId={selected}
              onSelect={select}
              view={view}
              setView={setView}
              trackRef={trackRef}
            />
          )}
          {tab === "people" && (
            <PeopleIndex
              layout={whole}
              onSelect={(id) => {
                select(id);
                setTab("chart");
              }}
            />
          )}
          {tab === "about" && <About />}
        </div>

        {selected && tab !== "about" && (
          <div className="w-[370px] shrink-0 max-lg:fixed max-lg:inset-y-0 max-lg:right-0 max-lg:z-20 max-lg:w-[88vw] max-lg:max-w-[370px] max-lg:shadow-2xl">
            <DetailPanel
              people={tree.people}
              id={selected}
              canEdit={canEdit}
              onClose={() => setSelected(null)}
              onSelect={select}
            />
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * Everyone in the tree, as a plain index. Grouping by family name makes people
 * findable without casting any one of them as the centre.
 */
const NAME_SUFFIX = /^(jr\.?|sr\.?|i{1,3}|iv|v)$/i;
/** Particles that belong to the surname: "Von Heeder", "St. John", "de la Cruz". */
const NAME_PARTICLE = /^(von|van|der|den|de|del|della|di|da|du|la|le|st\.?|saint|mac|o')$/i;

function surnameOf(name: string): string {
  const parts = name
    .replace(/[\u201c\u201d"][^\u201c\u201d"]*[\u201c\u201d"]/g, "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  while (parts.length > 1 && NAME_SUFFIX.test(parts[parts.length - 1])) parts.pop();
  if (!parts.length) return name;

  // Walk back over any particles so the whole surname stays together.
  let start = parts.length - 1;
  while (start > 1 && NAME_PARTICLE.test(parts[start - 1])) start -= 1;
  return parts.slice(start).join(" ");
}

function PeopleIndex({
  layout,
  onSelect,
}: {
  layout: FamilyLayout;
  onSelect: (id: string) => void;
}) {
  const [query, setQuery] = useState("");

  const groups = useMemo(() => {
    const everyone = layout.nodes.map((n) => n.person);
    const term = query.trim().toLowerCase();
    const matching = term
      ? everyone.filter(
          (p) =>
            p.name.toLowerCase().includes(term) ||
            (p.birthName ?? "").toLowerCase().includes(term) ||
            (p.nickname ?? "").toLowerCase().includes(term),
        )
      : everyone;

    const byFamily = new Map<string, typeof everyone>();
    for (const p of matching) {
      const key = surnameOf(p.name);
      byFamily.set(key, [...(byFamily.get(key) ?? []), p]);
    }
    const year = (s?: string) => Number(yearOf(s) ?? Number.POSITIVE_INFINITY);
    return [...byFamily.entries()]
      .map(([family, people]) => ({
        family,
        people: people.sort((a, b) => year(a.birth) - year(b.birth) || a.name.localeCompare(b.name)),
      }))
      .sort((a, b) => b.people.length - a.people.length || a.family.localeCompare(b.family));
  }, [layout, query]);

  const total = groups.reduce((n, g) => n + g.people.length, 0);

  return (
    <div className="h-full overflow-y-auto px-5 py-8">
      <div className="mx-auto max-w-3xl">
        <label className="block">
          <span className="sr-only">Search everyone in the tree</span>
          <Input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by name…"
          />
        </label>
        <p className="mt-2 text-xs text-muted-foreground">
          {total} {total === 1 ? "person" : "people"}
          {query.trim() ? " matching" : " in the tree"}, grouped by family name.
        </p>

        <div className="mt-8 space-y-9">
          {groups.map((g) => (
            <section key={g.family}>
              <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
                {g.family}
                <span className="ml-2 font-normal normal-case tracking-normal">
                  {g.people.length}
                </span>
              </h2>
              <ul className="mt-3 grid gap-1 sm:grid-cols-2">
                {g.people.map((p) => (
                  <li key={p.id}>
                    <button
                      onClick={() => onSelect(p.id)}
                      className="flex w-full items-baseline justify-between gap-3 rounded-md border border-transparent px-3 py-2 text-left transition hover:border-line hover:bg-paper"
                    >
                      <span className="truncate text-[13px] text-ink">{p.name}</span>
                      {lifespan(p) && (
                        <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
                          {lifespan(p)}
                        </span>
                      )}
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ))}

          {groups.length === 0 && (
            <p className="text-sm text-muted-foreground">No one in the tree matches that.</p>
          )}
        </div>
      </div>
    </div>
  );
}

function About() {
  return (
    <div className="h-full overflow-y-auto px-5 py-8">
      <div className="mx-auto max-w-2xl space-y-8 text-[14px] leading-relaxed text-ink">
        <section>
          <h2 className="text-xl font-semibold text-ink">How this tree was built</h2>
          <p className="mt-3 text-muted-foreground">
            Most of what is here comes from public records found online: obituaries,
            cemetery records, state vital-record indexes, published family histories and
            compiled genealogies. Some names in the newest generations come from the
            family itself, and those entries say so. Nothing was taken from a paid
            subscription database, and nothing was invented to fill a gap. Where a link is
            shaky, it says so.
          </p>
        </section>



        <section>
          <h3 className="font-semibold text-ink">Two things worth knowing</h3>
          <div className="mt-3 space-y-4 text-muted-foreground">
            <p>
              <strong className="text-ink">The surname is borrowed.</strong> John Leroy
              Hudson was born John Gracie Wynne in Norman, Oklahoma in 1895 and took the
              name Hudson as an adult. The family account is that he went absent without
              leave from the Army after a sergeant assaulted him, believed he had killed
              the man in the fight, and disappeared under a new name. After he died his
              sons asked their Wynne grandfather whether to change back. He told them to
              stay Hudsons. So the Hudson name in this family begins with him; the
              bloodline above it is Wynne.
            </p>
            <p>
              <strong className="text-ink">Where it stops, and why.</strong> The
              Odom side — Nora Florence Odom&rsquo;s parents, Albert C. Odom and Annie
              Avis — rests on the Texas birth index and goes no further without the
              original certificate or the 1940 census. Her 2001 obituary names an uncle,
              Joe Bailey Williams of Cunningham in Lamar County; he is the most promising
              thread to pull next.
            </p>
          </div>
        </section>

        <section>
          <h3 className="font-semibold text-ink">Dates</h3>
          <p className="mt-3 text-muted-foreground">
            The aim is to carry as many dates as can be established, so a card prints
            exactly what is known and no more: both years where both are known, an open
            range such as 1987&ndash; where the death year is not recorded, and the name
            alone where neither year has been found yet. A name alone marks work still to
            do rather than a person without dates &mdash; most of them are relatives whose
            dates the family knows and the records have not yet given up.
          </p>
        </section>

        <section>
          <h3 className="font-semibold text-ink">Living people</h3>
          <p className="mt-3 text-muted-foreground">
            The newest generations are living, and they are on the chart. Their names come
            from the family&rsquo;s own memorial page at thehudsonfam.com, from published
            obituaries, or from the family&rsquo;s own account, which each entry says
            plainly. Nothing anywhere was taken from
            people-search sites such as Spokeo or InstantCheckmate &mdash; those carry
            current addresses and phone numbers, and their &ldquo;relatives&rdquo; fields
            are inferred from shared addresses rather than from any record of kinship, so
            they are both intrusive and unreliable as evidence.
          </p>
        </section>

        <section>
          <h3 className="font-semibold text-ink">To go further</h3>
          <ul className="mt-3 list-disc space-y-1.5 pl-5 text-muted-foreground">
            <li>
              Order Nora Florence Odom&rsquo;s 1934 birth certificate from Texas Vital
              Statistics — it will give both parents&rsquo; ages and birthplaces.
            </li>
            <li>
              Find Albert C. Odom and Annie Avis in the 1940 census for Gregg County to
              pick up their ages, birth states and other children.
            </li>
            <li>
              Trace Joe Bailey Williams of Cunningham, Lamar County, to work out which
              side of Nora&rsquo;s family he belongs to.
            </li>
            <li>
              Request John Leroy Hudson&rsquo;s Veterans Administration file — it may
              document the Wynne-to-Hudson name change directly.
            </li>
            <li>
              Robert W. Hudson Jr.&rsquo;s 2006 obituary counts four grandchildren without
              naming them. Porter Loring&rsquo;s guestbook or a later family obituary
              would identify them.
            </li>
            <li>
              Vonda&rsquo;s, Carol&rsquo;s and Belinda&rsquo;s children appear in no
              published source — Nora&rsquo;s 2001 obituary names no grandchildren at
              all. Their names here rest on family knowledge until an obituary, a marriage
              record or a birth index entry names their parents.
            </li>
            <li>
              The Wynne descent above about 1760 is repeated in many trees but is
              genuinely disputed. Treat it as unproven until you see the Virginia records.
            </li>
          </ul>
        </section>

        <p className="border-t border-line pt-6 text-xs text-muted-foreground">
          Compiled December 2026 from public sources. Click any person in the chart to see
          exactly which record supports them.
        </p>
      </div>
    </div>
  );
}
