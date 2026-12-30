"use client";

import { useMemo } from "react";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { changesBetween, treeProblem } from "@/lib/family-tree/edit";
import type { FamilyData } from "@/lib/family-tree/tree";
import { DeletePerson } from "./delete-person";

interface PersonToolsProps {
  id: string;
  tree: FamilyData;
  /** The chart only draws parents above the line it starts from. */
  isAncestor: boolean;
  onAdd: (kind: "child" | "parent") => void;
  onDeleted: () => void;
  onDeletedFocus: () => void;
}

/** What the owner can do with the person who is open, besides editing them. */
export default function PersonTools({
  id,
  tree,
  isAncestor,
  onAdd,
  onDeleted,
  onDeletedFocus,
}: PersonToolsProps) {
  const { people, rootId } = tree;
  const person = people[id];
  const problem = useMemo(() => {
    const rest = { ...people };
    delete rest[id];
    return treeProblem(rest, changesBetween(people, rest));
  }, [people, id]);

  return (
    <div className="flex flex-wrap gap-2 border-b border-line px-5 py-3">
      <Button variant="outline" size="sm" onClick={() => onAdd("child")}>
        <Plus className="size-4" />
        Add child
      </Button>
      {isAncestor && !(person.father && person.mother) && (
        <Button variant="outline" size="sm" onClick={() => onAdd("parent")}>
          <Plus className="size-4" />
          Add parent
        </Button>
      )}
      {id !== rootId && (
        <DeletePerson
          id={id}
          name={person.name}
          problem={problem}
          onDeleted={onDeleted}
          onDeletedFocus={onDeletedFocus}
        />
      )}
    </div>
  );
}
