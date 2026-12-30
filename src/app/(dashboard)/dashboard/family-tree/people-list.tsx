"use client";

import { useState } from "react";
import Link from "next/link";
import { Input } from "@/components/ui/input";

interface PersonRow {
  id: string;
  name: string;
  birthName?: string;
  nickname?: string;
  dates: string;
  parents: string[];
}

export function PeopleList({ people }: { people: PersonRow[] }) {
  const [query, setQuery] = useState("");
  const term = query.trim().toLowerCase();
  const shown = people.filter((p) =>
    [p.name, p.birthName, p.nickname].some((n) => n?.toLowerCase().includes(term)),
  );

  return (
    <section className="mt-4">
      <Input
        type="search"
        aria-label="Search the family tree"
        placeholder="Search by name…"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      <p className="mt-2 text-xs text-muted-foreground" aria-live="polite">
        {shown.length} {shown.length === 1 ? "person" : "people"}
      </p>
      <ul className="mt-2 max-h-[28rem] divide-y divide-border overflow-y-auto rounded-xl border border-border bg-card">
        {shown.map((p) => (
          <li key={p.id}>
            <Link
              href={`/dashboard/family-tree/${p.id}`}
              className="flex flex-wrap items-baseline gap-x-3 px-4 py-2.5 text-sm transition-colors hover:bg-muted focus-visible:bg-muted focus-visible:outline-none"
            >
              <span className="font-medium text-foreground">{p.name}</span>
              {p.dates && <span className="text-xs text-muted-foreground tabular-nums">{p.dates}</span>}
              {p.parents.length > 0 && (
                <span className="ml-auto text-xs text-muted-foreground">
                  Child of {p.parents.join(" and ")}
                </span>
              )}
            </Link>
          </li>
        ))}
        {shown.length === 0 && (
          <li className="px-4 py-6 text-center text-sm text-muted-foreground">
            No one in the tree matches that.
          </li>
        )}
      </ul>
    </section>
  );
}
