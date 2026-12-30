"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";
import { Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { Person } from "@/lib/family-tree/people";
import { lifespan, yearOf, type FamilyData } from "@/lib/family-tree/tree";

/** yearOf returns the printed year as text; sorting needs a number. */
const birthYear = (s?: string) => Number(yearOf(s) ?? Number.POSITIVE_INFINITY);

export default function DetailPanel({
  people: PEOPLE,
  id,
  onEdit,
  tools,
  onClose,
  onSelect,
}: {
  people: FamilyData["people"];
  id: string;
  /** Shows the edit icon. Only for the owner. */
  onEdit?: () => void;
  /** What else the owner can do with this person. */
  tools?: ReactNode;
  onClose: () => void;
  onSelect: (id: string) => void;
}) {
  const titleId = useId();
  const panelRef = useRef<HTMLElement>(null);
  // Someone opened from this panel or the People tab takes the button that was
  // pressed with them, so the keyboard carries on from here.
  useEffect(() => {
    if (document.activeElement === document.body) panelRef.current?.focus({ preventScroll: true });
  }, []);

  const p = PEOPLE[id];
  if (!p) return null;

  // This person's own place in the family, not their distance from one
  // particular descendant.
  const parents = [p.father, p.mother]
    .filter((x): x is string => Boolean(x) && Boolean(PEOPLE[x!]))
    .map((x) => PEOPLE[x]);
  const children = Object.values(PEOPLE)
    .filter((c) => c.father === id || c.mother === id)
    .sort((a, b) => birthYear(a.birth) - birthYear(b.birth));
  const siblings = Object.values(PEOPLE)
    .filter((s) => s.id !== id && parents.some((a) => s.father === a.id || s.mother === a.id))
    .sort((a, b) => birthYear(a.birth) - birthYear(b.birth));
  /** The other parent of their children, who may or may not have been a spouse. */
  const partners = [...new Set(children.flatMap((c) => [c.father, c.mother]))]
    .filter((x): x is string => Boolean(x) && x !== id && Boolean(PEOPLE[x!]))
    .map((x) => PEOPLE[x]);

  return (
    <aside
      ref={panelRef}
      tabIndex={-1}
      aria-labelledby={titleId}
      className="flex h-full w-full flex-col border-l border-line bg-paper outline-none max-lg:portrait:border-l-0 max-lg:portrait:border-t"
    >
      <header className="flex items-start justify-between gap-3 border-b border-line p-5">
        <div className="min-w-0">
          <h2 id={titleId} className="text-lg font-semibold leading-tight text-ink">{p.name}</h2>
          {lifespan(p) && <p className="mt-0.5 text-sm text-muted-foreground">{lifespan(p)}</p>}
          {p.birthName && (
            <p className="mt-1.5 text-xs text-muted-foreground">Born {p.birthName}</p>
          )}
          {p.nickname && <p className="mt-0.5 text-xs text-muted-foreground">Known as “{p.nickname}”</p>}
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          {onEdit && (
            <Button
              variant="outline"
              size="icon-sm"
              aria-label={`Edit ${p.name}`}
              title={`Edit ${p.name}`}
              onClick={onEdit}
            >
              <Pencil className="size-4" />
            </Button>
          )}
          <button
            onClick={onClose}
            aria-label="Close"
            className="shrink-0 rounded-md p-1.5 text-muted-foreground transition hover:bg-line hover:text-ink"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              <path d="M18 6 6 18M6 6l12 12" />
            </svg>
          </button>
        </div>
      </header>
      {tools}

      <div className="flex-1 space-y-6 overflow-y-auto p-5">
        <dl className="space-y-2.5 text-sm empty:hidden">
          <Fact label="Born" value={p.birth} sub={p.birthPlace} />
          <Fact label="Died" value={p.death} sub={p.deathPlace} />
          <Fact label="Spouse" value={p.spouse} />
          <Fact label="Married" value={p.marriage} />
          <Fact label="Buried" value={p.burial} />
          <Fact label="Occupation" value={p.occupation} />
        </dl>

        {p.evidence && (
          <section>
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              What the records show
            </h3>
            <p className="text-[13px] leading-relaxed text-muted-foreground">{p.evidence}</p>
          </section>
        )}

        {p.notes && p.notes.length > 0 && (
          <section>
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Notes
            </h3>
            <ul className="space-y-2">
              {p.notes.map((n, i) => (
                <li key={i} className="flex gap-2 text-[13px] leading-relaxed text-ink">
                  <span className="mt-[7px] h-1 w-1 shrink-0 rounded-full bg-dim" />
                  <span>{n}</span>
                </li>
              ))}
            </ul>
          </section>
        )}

        <Relatives title="Parents" people={parents} onSelect={onSelect} />
        <Relatives title="Brothers and sisters" people={siblings} onSelect={onSelect} />
        <Relatives title="Had children with" people={partners} onSelect={onSelect} />
        <Relatives title="Children" people={children} onSelect={onSelect} />

        {p.sources && p.sources.length > 0 && (
          <section>
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Sources
            </h3>
            <ul className="space-y-3">
              {p.sources.map((s, i) => (
                <li key={i} className="rounded-lg border border-line bg-canvas/70 p-3">
                  {s.url ? (
                    <a
                      href={s.url}
                      target="_blank"
                      rel="noreferrer noopener"
                      className="text-[13px] font-medium text-brand underline-offset-2 hover:underline"
                    >
                      {s.label}
                    </a>
                  ) : (
                    <span className="text-[13px] font-medium text-ink">{s.label}</span>
                  )}
                  {s.detail && (
                    <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">{s.detail}</p>
                  )}
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </aside>
  );
}

function Fact({ label, value, sub }: { label: string; value?: string; sub?: string }) {
  if (!value && !sub) return null;
  return (
    <div className="flex gap-3">
      <dt className="w-20 shrink-0 text-xs uppercase tracking-wide text-muted-foreground">{label}</dt>
      <dd className="min-w-0 text-ink">
        {value}
        {sub && <span className="block text-[13px] text-muted-foreground">{sub}</span>}
      </dd>
    </div>
  );
}

function Relatives({
  title,
  people,
  onSelect,
}: {
  title: string;
  people: Person[];
  onSelect: (id: string) => void;
}) {
  if (!people.length) return null;
  return (
    <section>
      <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
        {title}
      </h3>
      <ul className="space-y-0.5">
        {people.map((p) => (
          <li key={p.id}>
            <RelativeButton person={p} onSelect={onSelect} />
          </li>
        ))}
      </ul>
    </section>
  );
}

function RelativeButton({
  person,
  onSelect,
}: {
  person: Person;
  onSelect: (id: string) => void;
}) {
  const dates = lifespan(person);
  return (
    <button
      onClick={() => onSelect(person.id)}
      className="flex w-full items-baseline gap-2 rounded px-2 py-1 text-left text-[13px] text-ink transition hover:bg-line"
    >
      <span className="truncate">{person.name}</span>
      {dates && <span className="shrink-0 text-xs text-muted-foreground">{dates}</span>}
    </button>
  );
}
