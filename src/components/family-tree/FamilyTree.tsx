"use client";

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { useSearchParams } from "next/navigation";
import { History } from "lucide-react";
import FamilyChart, { focusPerson } from "@/components/family-tree/FamilyChart";
import DetailPanel from "@/components/family-tree/DetailPanel";
import type { EditTask } from "@/components/family-tree/editor/person-editor";
import type { LeaveGuard } from "@/components/family-tree/editor/unsaved-changes";
import { START_TRACK, START_VIEW, type ChartTrack, type View } from "@/components/family-tree/view";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { matchesNames } from "@/lib/family-tree/names";
import { lifespan, yearOf, type FamilyData } from "@/lib/family-tree/tree";
import { buildFamilyLayout, type FamilyLayout } from "@/lib/family-tree/family";
import type { Person } from "@/lib/family-tree/people";
import type { PublicPhoto } from "@/lib/public-photo";
import type { RecentChange } from "@/lib/family-tree/store";

// Fetched only for the owner: nobody else downloads the editor. Each is used in
// a Suspense of its own, or the whole tree would go blank until it arrives.
const PersonEditor = dynamic(() => import("./editor/person-editor"));
const PersonTools = dynamic(() => import("./editor/person-tools"));
const RecentChanges = dynamic(() => import("./editor/recent-changes"));

interface Editor {
  /** The saved copy each form starts from, by person. */
  versions: Record<string, string>;
  changes: RecentChange[];
}

/** As the server names the page: the site's name comes from the root layout. */
const PAGE_TITLE = "Hudson Family Tree | The Hudson Family";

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

/**
 * Who is open is kept in the address, so they can be shared and the browser's
 * Back returns to the person before. Next keeps useSearchParams in step.
 */
function openInAddress(id: string | null) {
  const { pathname } = window.location;
  window.history.pushState(null, "", id ? `${pathname}?person=${encodeURIComponent(id)}` : pathname);
}

/** Upright on a phone or tablet, an open form lies over the chart and the People tab. */
const formCovers = () => window.matchMedia("(width < 64rem) and (orientation: portrait)").matches;

export default function FamilyTree({
  tree,
  photos = {},
  editor,
}: {
  tree: FamilyData;
  /** Each person's photos. */
  photos?: Record<string, PublicPhoto[]>;
  /** Only for the owner: lets them change the tree here. The server checks every save. */
  editor?: Editor;
}) {
  const [tab, setTab] = useState<Tab>("chart");
  const [query, setQuery] = useState("");
  const rootRef = useRef<HTMLDivElement>(null);

  /** The form that is open in place of the panel. */
  const [task, setTask] = useState<EditTask | null>(null);
  const [showChanges, setShowChanges] = useState(false);
  const changesRef = useRef<HTMLButtonElement>(null);
  /** Just added or deleted: the address and the tree catch up a moment apart. */
  const [settling, setSettling] = useState<{ id: string; gone?: boolean } | null>(null);
  /** Set while the form has something typed in it. */
  const guardRef = useRef<LeaveGuard | null>(null);
  const leaveForm = useCallback((go: () => void) => {
    if (guardRef.current) guardRef.current(go);
    else go();
  }, []);

  const linked = useSearchParams().get("person");
  const selected = linked && Object.hasOwn(tree.people, linked) ? linked : null;
  // Once both have, a link to someone deleted says so again, as Back can lead there.
  if (settling && (settling.gone ? linked !== settling.id : Object.hasOwn(tree.people, settling.id))) {
    setSettling(null);
  }

  // Named in the title, so history, bookmarks and tabs can be told apart.
  const openName = selected && tree.people[selected].name;
  useEffect(() => {
    document.title = openName ? `${openName} | ${PAGE_TITLE}` : PAGE_TITLE;
  }, [openName]);

  // Someone beyond the chosen depth is not drawn, so go just deep enough.
  // Once per person: Depth can still be lowered past them afterwards.
  const [maxGen, setMaxGen] = useState(() =>
    selected ? depthShowing(tree, selected, OPENING_DEPTH) : OPENING_DEPTH,
  );
  const [reached, setReached] = useState(selected);
  if (selected !== reached) {
    setReached(selected);
    if (selected) setMaxGen(depthShowing(tree, selected, maxGen));
    setTask(null);
  }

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

  const select = (id: string) => {
    if (id !== selected) leaveForm(() => openInAddress(id));
  };

  const close = useCallback(() => {
    if (!selected) return;
    leaveForm(() => {
      openInAddress(null);
      // Back to their card, or the keyboard would start again from the top.
      focusPerson(rootRef.current, selected);
    });
  }, [selected, leaveForm]);

  const closeForm = useCallback(() => leaveForm(() => setTask(null)), [leaveForm]);

  useEffect(() => {
    if (!selected) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented) return;
      // In the search box, Escape clears the search.
      if (e.target instanceof HTMLInputElement && e.target.type === "search") return;
      if (task) closeForm();
      else close();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [selected, task, close, closeForm]);

  // The panel belongs to someone on the chart, so it closes when they leave it.
  const changeDepth = (depth: number) => {
    if (!selected || buildFamilyLayout(tree, depth).byId.has(selected)) setMaxGen(depth);
    else {
      leaveForm(() => {
        setMaxGen(depth);
        openInAddress(null);
      });
    }
  };

  return (
    // On a very short screen it takes the whole height, and the page scrolls.
    <div
      ref={rootRef}
      className="flex h-[max(calc(100dvh-var(--site-header)-var(--site-footer)),min(100dvh,26rem))] flex-col bg-canvas text-ink print:block print:h-auto"
    >
      <header className="flex shrink-0 flex-wrap items-center gap-x-4 gap-y-2 border-b border-line px-4 py-2">
        <div>
          <h1 className="text-[0.9375rem] font-semibold tracking-tight">
            The Hudson Family Tree
          </h1>
          {/* Dropped on a phone held sideways, so the controls fit on one line. */}
          <p className="text-xs text-muted-foreground max-lg:landscape:hidden">
            {stats.generations} generations · {stats.people} people · back to about{" "}
            {stats.earliest}
          </p>
        </div>

        <div
          role="group"
          aria-label="Show"
          className="tree-tabs no-print flex gap-0.5 rounded-lg bg-band p-0.5 text-[0.8125rem]"
        >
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
              // The Method tab has no panel, so a form goes with it. So does one lying over the tab.
              onClick={() =>
                task && (k === "about" || formCovers())
                  ? leaveForm(() => { setTask(null); setTab(k); })
                  : setTab(k)
              }
              className={`rounded-md px-3 py-1.5 text-[0.8125rem] font-medium transition ${
                tab === k
                  ? "bg-brand text-paper"
                  : "text-ink hover:bg-paper/60"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {editor && (
          <Button
            ref={changesRef}
            variant="outline"
            size="sm"
            className="no-print max-lg:aspect-square max-lg:p-0"
            aria-label="Recent changes"
            title="Recent changes"
            // Undoing one can change the person in the form.
            onClick={() => leaveForm(() => { setTask(null); setShowChanges(true); })}
          >
            <History className="size-4" />
            <span className="max-lg:hidden">Recent changes</span>
          </Button>
        )}

        {tab === "chart" && (
          <div className="no-print ml-auto flex flex-wrap items-center gap-x-4 gap-y-1.5">
            <label className="flex items-center gap-2 text-xs text-muted-foreground">
              Depth
              <input
                type="range"
                min={1}
                max={whole.topGen}
                value={Math.min(maxGen, whole.topGen)}
                onChange={(e) => changeDepth(Number(e.target.value))}
                aria-valuetext={`${shown.depths} generations`}
                className="h-6 w-28 accent-brand"
              />
              <span className="w-16 tabular-nums text-muted-foreground">
                {shown.depths} gens
              </span>
            </label>
          </div>
        )}
      </header>

      {linked && !selected && linked !== settling?.id && (
        <div
          role="status"
          className="no-print flex shrink-0 items-center justify-between gap-3 border-b border-line bg-band px-4 py-2 text-[0.8125rem] text-ink"
        >
          <p>That person isn&rsquo;t in the tree. They may have been removed, or the link is wrong.</p>
          <button
            type="button"
            onClick={() => openInAddress(null)}
            className="shrink-0 font-medium underline underline-offset-2"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Upright, a phone or tablet has the panel below the chart, not over it. */}
      <div className="relative flex min-h-0 flex-1 max-lg:portrait:flex-col print:block">
        <div className="min-h-0 min-w-0 flex-1">
          {tab === "chart" && (
            <FamilyChart
              layout={shown}
              selectedId={selected}
              onSelect={select}
              onClear={close}
              onShowParents={(id) => {
                const { father, mother } = tree.people[id];
                setMaxGen(depthShowing(tree, (father ?? mother)!, maxGen));
              }}
              view={view}
              setView={setView}
              trackRef={trackRef}
              people={tree.people}
            />
          )}
          {tab === "people" && (
            <PeopleIndex
              layout={whole}
              query={query}
              setQuery={setQuery}
              onSelect={(id) => {
                select(id);
                setTab("chart");
              }}
            />
          )}
          {tab === "about" && <About />}
        </div>

        {selected && tab !== "about" && (
          <div
            className={`no-print max-w-[55%] shrink-0 max-lg:portrait:w-full max-lg:portrait:max-w-none ${
              // Upright, a phone has no room for the chart beside a form and a keyboard.
              task
                ? "w-[27.5rem] max-lg:portrait:absolute max-lg:portrait:inset-0 max-lg:portrait:z-10"
                : "w-[23.125rem] max-lg:portrait:h-[55%]"
            }`}
          >
            {editor && task ? (
              <Suspense>
                <PersonEditor
                  key={`${task.kind} ${task.id} ${editor.versions[task.id]}`}
                  task={task}
                  people={tree.people}
                  versions={editor.versions}
                  guardRef={guardRef}
                  onClose={closeForm}
                  onCancel={() => setTask(null)}
                  onSaved={(id) => {
                    setTask(null);
                    setSettling({ id });
                    if (id !== selected) openInAddress(id);
                  }}
                />
              </Suspense>
            ) : (
              <DetailPanel
                key={selected}
                people={tree.people}
                id={selected}
                photos={photos[selected]}
                onEdit={editor && (() => setTask({ kind: "edit", id: selected }))}
                tools={
                  editor && (
                    <Suspense fallback={<div className="h-[calc(3.5rem+1px)] shrink-0 border-b border-line" />}>
                      <PersonTools
                        id={selected}
                        tree={tree}
                        isAncestor={whole.byId.get(selected)?.isAncestor ?? false}
                        onAdd={(kind) => setTask({ kind, id: selected })}
                        onDeleted={() => {
                          setSettling({ id: selected, gone: true });
                          openInAddress(null);
                        }}
                        // Their own card has gone, so the keyboard goes to the nearest relative's.
                        onDeletedFocus={() => {
                          const { father, mother } = tree.people[selected];
                          const children = Object.values(tree.people)
                            .filter((p) => p.father === selected || p.mother === selected)
                            .map((p) => p.id);
                          const next = [father, mother, ...children].find((id) => id && shown.byId.has(id));
                          if (next) focusPerson(rootRef.current, next);
                        }}
                      />
                    </Suspense>
                  )
                }
                onClose={close}
                onSelect={select}
              />
            )}
          </div>
        )}
      </div>

      {editor && (
        <Suspense>
          <RecentChanges
            changes={editor.changes}
            open={showChanges}
            buttonRef={changesRef}
            treeRef={rootRef}
            onOpenChange={setShowChanges}
            onSelect={(id) => {
              setShowChanges(false);
              setTab("chart");
              select(id);
            }}
          />
        </Suspense>
      )}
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
  query,
  setQuery,
  onSelect,
}: {
  layout: FamilyLayout;
  /** Held by the page, so a search is still there after opening someone. */
  query: string;
  setQuery: (query: string) => void;
  onSelect: (id: string) => void;
}) {
  const { groups, total } = useMemo(() => {
    const everyone = layout.nodes.map((n) => n.person);
    const matching = everyone.filter((p) =>
      matchesNames(query, [p.name, p.birthName, p.nickname, p.spouse]),
    );

    // Someone who changed their surname is under both, as either may be looked for.
    const byFamily = new Map<string, typeof everyone>();
    for (const p of matching) {
      for (const key of new Set([surnameOf(p.name), surnameOf(p.birthName ?? p.name)])) {
        byFamily.set(key, [...(byFamily.get(key) ?? []), p]);
      }
    }
    const year = (s?: string) => Number(yearOf(s) ?? Number.POSITIVE_INFINITY);
    const groups = [...byFamily.entries()]
      .map(([family, people]) => ({
        family,
        people: people.sort((a, b) => year(a.birth) - year(b.birth) || a.name.localeCompare(b.name)),
      }))
      .sort((a, b) => a.family.localeCompare(b.family));
    return { groups, total: matching.length };
  }, [layout, query]);

  /** What a name alone doesn't explain: why they are under this family, or match the search. */
  const why = (p: Person, family: string) => {
    if (surnameOf(p.name) !== family) return `born ${p.birthName}`;
    const named = matchesNames(query, [p.name, p.birthName, p.nickname]);
    return named ? "" : `married ${p.spouse}`;
  };

  return (
    <div className="h-full overflow-y-auto px-5 py-8 print:h-auto">
      <div className="mx-auto max-w-3xl">
        <label className="no-print block">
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
          {query.trim() ? " matching" : " in the tree"}, by family name, A to Z.
        </p>

        <div className="mt-8 space-y-6">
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
                      data-person={p.id}
                      onClick={() => onSelect(p.id)}
                      className="flex w-full items-baseline justify-between gap-3 rounded-md border border-transparent px-3 py-2 text-left transition hover:border-line hover:bg-paper"
                    >
                      <span className="min-w-0 text-[0.8125rem] text-ink">
                        <span className="block truncate">{p.name}</span>
                        {why(p, g.family) && (
                          <span className="block text-xs text-muted-foreground">{why(p, g.family)}</span>
                        )}
                      </span>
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
    <div
      role="region"
      aria-label="Method"
      // Nothing in it takes the keyboard, so it does: the arrow keys scroll it.
      tabIndex={0}
      className="h-full overflow-y-auto px-5 py-8 print:h-auto"
    >
      <div className="mx-auto max-w-2xl space-y-8 text-sm leading-relaxed text-ink">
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
