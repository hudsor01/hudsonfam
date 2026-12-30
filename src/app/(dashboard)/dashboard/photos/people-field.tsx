"use client";

import { useState } from "react";
import { UserPlus, X } from "lucide-react";
import { matchNames, type PersonOption } from "@/components/family-tree/editor/parent-picker";
import { Button } from "@/components/ui/button";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import type { PhotoDetailsValues } from "@/lib/photo-details";

type People = PhotoDetailsValues["people"];

interface PeopleFieldProps {
  id: string;
  value: People;
  /** Everyone in the family tree. */
  options: PersonOption[];
  error?: string;
  onChange: (people: People) => void;
}

/** Who is in the photo: picked from the family tree, or a name typed for anyone else. */
export function PeopleField({ id, value, options, error, onChange }: PeopleFieldProps) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const chosen = new Set(value.map((p) => p.personId));
  const typed = search.trim();

  function add(person: People[number]) {
    onChange([...value, person]);
    setSearch("");
    setOpen(false);
  }

  return (
    <div role="group" aria-labelledby={`${id}-label`} aria-describedby={error ? `${id}-error` : undefined}>
      <p id={`${id}-label`} className="mb-1.5 text-xs text-muted-foreground">
        Who is in it
      </p>
      {value.length > 0 && (
        <ul className="mb-2 flex flex-wrap gap-2">
          {value.map((p, i) => (
            <li
              key={p.personId ?? `${i} ${p.name}`}
              className="inline-flex min-w-0 items-center rounded-full border border-border bg-card pl-3 text-sm text-foreground"
            >
              <span className="truncate">{p.name}</span>
              <button
                type="button"
                aria-label={`Remove ${p.name}`}
                onClick={() => {
                  onChange(value.filter((_, at) => at !== i));
                  // The button that had the focus is gone.
                  document.getElementById(id)?.focus();
                }}
                className="grid size-8 shrink-0 place-items-center rounded-full text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
              >
                <X className="size-4" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
      {/* modal: otherwise the list can't be scrolled inside a dialog. */}
      <Popover modal open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button id={id} type="button" variant="outline" size="sm" className="gap-2">
            <UserPlus className="size-4" aria-hidden="true" />
            Add someone
          </Button>
        </PopoverTrigger>
        <PopoverContent align="start" className="w-80 max-w-[calc(100vw-2rem)] p-0">
          <Command filter={matchNames}>
            <CommandInput placeholder="Search the tree or type a name…" value={search} onValueChange={setSearch} />
            <CommandList>
              <CommandEmpty>No one matches that.</CommandEmpty>
              <CommandGroup>
                {options
                  .filter((o) => !chosen.has(o.id))
                  .map((o) => (
                    <CommandItem
                      key={o.id}
                      value={o.id}
                      keywords={[o.names]}
                      onSelect={() => add({ personId: o.id, name: o.name })}
                    >
                      <span className="truncate">{o.name}</span>
                      <span className="ml-auto text-xs text-muted-foreground">{o.dates}</span>
                    </CommandItem>
                  ))}
                {typed && (
                  <CommandItem
                    value={`typed ${typed}`}
                    keywords={[typed]}
                    onSelect={() => add({ personId: null, name: typed })}
                  >
                    <span className="truncate">Add “{typed}”</span>
                    <span className="ml-auto shrink-0 text-xs text-muted-foreground">not in the tree</span>
                  </CommandItem>
                )}
              </CommandGroup>
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>
      {error && (
        <p id={`${id}-error`} className="mt-1 text-xs text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
