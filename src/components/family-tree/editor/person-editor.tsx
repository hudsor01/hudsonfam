"use client";

import { useEffect, useId, useRef, type RefObject } from "react";
import { X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { personToForm } from "@/lib/family-tree/edit";
import { EMPTY_PERSON } from "@/lib/family-tree/person-schema";
import { partnersOf, type FamilyData } from "@/lib/family-tree/tree";
import { PersonForm } from "./person-form";
import { personOptions } from "./person-options";
import type { LeaveGuard } from "./unsaved-changes";

/** Changing someone, or adding someone as their child or parent. */
export interface EditTask {
  kind: "edit" | "child" | "parent";
  id: string;
}

interface PersonEditorProps {
  task: EditTask;
  people: FamilyData["people"];
  versions: Record<string, string>;
  guardRef: RefObject<LeaveGuard | null>;
  /** Asks first if something was typed. */
  onClose: () => void;
  onCancel: () => void;
  onSaved: (id: string) => void;
}

export default function PersonEditor({
  task: { kind, id },
  people,
  versions,
  guardRef,
  onClose,
  onCancel,
  onSaved,
}: PersonEditorProps) {
  const titleId = useId();
  const panelRef = useRef<HTMLElement>(null);
  // The button that opened this went with the panel it was on, so the keyboard
  // carries on from here: in the first box when adding someone.
  useEffect(() => {
    const first = kind === "edit" ? null : panelRef.current?.querySelector("input");
    (first ?? panelRef.current)?.focus({ preventScroll: true });
  }, [kind]);

  // "Changes saved" from the last form would lie over this one's Save button.
  useEffect(() => {
    toast.dismiss();
  }, []);

  const person = people[id];
  const title = {
    edit: `Edit ${person.name}`,
    child: `Add a child of ${person.name}`,
    parent: `Add a parent of ${person.name}`,
  }[kind];
  const editing = kind === "edit";
  // Filled in where there is no question who it is. It can still be changed.
  const partners = kind === "child" ? partnersOf(people, id) : [];
  const newPerson = {
    ...EMPTY_PERSON,
    parentA: kind === "child" ? id : "",
    parentB: partners.length === 1 ? partners[0].id : "",
  };

  return (
    <aside
      ref={panelRef}
      tabIndex={-1}
      aria-labelledby={titleId}
      className="flex h-full w-full flex-col border-l border-line bg-paper outline-none max-lg:portrait:border-l-0 max-lg:portrait:border-t"
    >
      <header className="flex items-center justify-between gap-3 border-b border-line px-5 py-3.5">
        <h2 id={titleId} className="min-w-0 text-lg font-semibold leading-tight text-ink">
          {title}
        </h2>
        <Button variant="ghost" size="icon-sm" aria-label="Close the form" onClick={onClose}>
          <X className="size-4" />
        </Button>
      </header>
      {/* relative: hidden labels and inputs are placed against this box. Without
          it they stretch the page itself, which then scrolls on into nothing. */}
      <div className="@container relative min-h-0 flex-1 overflow-y-auto px-5 pt-5">
        <PersonForm
          id={editing ? id : null}
          version={editing ? versions[id] : null}
          parentOf={kind === "parent" ? id : undefined}
          initial={editing ? personToForm(person) : newPerson}
          options={personOptions(people, editing ? id : undefined)}
          guardRef={guardRef}
          onCancel={onCancel}
          onSaved={onSaved}
        />
      </div>
    </aside>
  );
}
