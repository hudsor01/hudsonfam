"use client";

import { useState } from "react";
import { ChevronsUpDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { matchesNames } from "@/lib/family-tree/names";

export interface PersonOption {
  id: string;
  name: string;
  dates: string;
  /** Every name they can be found by. */
  names: string;
}

/** Everyone whose names contain each word typed. The built-in matching is looser: "angela" finds "Elizabeth Garlington". */
export function matchNames(_value: string, search: string, names: string[] = []) {
  return matchesNames(search, names) ? 1 : 0;
}

interface ParentPickerProps {
  id: string;
  label: string;
  value: string;
  options: PersonOption[];
  error?: string;
  onChange: (id: string) => void;
}

export function ParentPicker({ id, label, value, options, error, onChange }: ParentPickerProps) {
  const [open, setOpen] = useState(false);
  const chosen = options.find((o) => o.id === value);

  function choose(next: string) {
    onChange(next);
    setOpen(false);
  }

  return (
    <div>
      <Label id={`${id}-label`} htmlFor={id} className="mb-1.5 block text-xs font-normal text-muted-foreground">
        {label}
      </Label>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            id={id}
            type="button"
            variant="outline"
            // So who is chosen is read out, not only the label.
            aria-labelledby={`${id}-label ${id}-value`}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? `${id}-error` : undefined}
            className="w-full justify-between border-input-border font-normal"
          >
            <span id={`${id}-value`} className="truncate">{chosen ? chosen.name : "Not recorded"}</span>
            <ChevronsUpDown className="size-4 shrink-0 text-muted-foreground" />
          </Button>
        </PopoverTrigger>
        <PopoverContent align="start" className="w-80 p-0">
          <Command filter={matchNames}>
            <CommandInput placeholder="Search by name…" />
            <CommandList>
              <CommandEmpty>No one in the tree matches that.</CommandEmpty>
              <CommandGroup>
                <CommandItem value="Not recorded" keywords={["Not recorded"]} onSelect={() => choose("")}>
                  Not recorded
                </CommandItem>
                {options.map((o) => (
                  <CommandItem key={o.id} value={o.id} keywords={[o.names]} onSelect={() => choose(o.id)}>
                    <span className="truncate">{o.name}</span>
                    <span className="ml-auto text-xs text-muted-foreground">{o.dates}</span>
                  </CommandItem>
                ))}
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
