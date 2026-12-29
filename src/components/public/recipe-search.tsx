"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  CommandDialog,
  CommandInput,
  CommandList,
  CommandGroup,
  CommandItem,
  CommandShortcut,
} from "@/components/ui/command";
import {
  createRecipeSearch,
  type RecipeHit,
  type RecipeSearchResults,
  type RecipeText,
} from "@/lib/recipe-search";
import type { RecipeIndexEntry } from "@/lib/recipes";

interface RecipeSearchProps {
  index: RecipeIndexEntry[];
}

type Search = (query: string) => RecipeSearchResults;

const MAX_TEXT_MATCHES = 50;

async function fetchRecipeText(): Promise<RecipeText[]> {
  const res = await fetch("/api/recipes/search-text");
  if (!res.ok) throw new Error(`Recipe search text: ${res.status}`);
  return res.json();
}

export function RecipeSearch({ index }: RecipeSearchProps) {
  const [open, setOpen] = useState(false);
  const [fullSearch, setFullSearch] = useState<Search | null>(null);
  const [failed, setFailed] = useState(false);
  const requested = useRef(false);
  const router = useRouter();

  // The ingredients and steps are a separate download, made the first time
  // search opens, so pages with a search box do not get heavier.
  const loadText = useCallback(() => {
    if (requested.current) return;
    requested.current = true;
    setFailed(false);
    fetchRecipeText().then(
      (texts) => setFullSearch(() => createRecipeSearch(index, texts)),
      () => {
        requested.current = false; // try again the next time search opens
        setFailed(true);
      },
    );
  }, [index]);

  // Cmd/Ctrl+K toggles this dialog. Listening in the capture phase runs before
  // the site-wide CommandPalette, which skips the event once it is handled.
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key === "k") {
        e.preventDefault();
        loadText();
        setOpen((prev) => !prev);
      }
    }
    document.addEventListener("keydown", handleKeyDown, true);
    return () => document.removeEventListener("keydown", handleKeyDown, true);
  }, [loadText]);

  function handleSelect(slug: string) {
    router.push(`/recipes/${slug}`);
    setOpen(false);
  }

  return (
    <>
      {/* Visible trigger button — real <button> element, focusable, labeled */}
      <button
        type="button"
        onClick={() => {
          loadText();
          setOpen(true);
        }}
        className="inline-flex items-center gap-2 rounded-lg border border-border bg-card px-4 py-2.5 text-sm text-muted-foreground hover:border-primary/40 hover:text-foreground transition-colors min-h-11 w-full sm:w-auto sm:max-w-xs"
        aria-label="Search recipes"
      >
        <svg
          xmlns="http://www.w3.org/2000/svg"
          className="h-4 w-4 shrink-0"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth={2}
          aria-hidden="true"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M21 21l-4.35-4.35M17 11A6 6 0 1 1 5 11a6 6 0 0 1 12 0z"
          />
        </svg>
        <span className="flex-1 text-left">Search recipes</span>
        <CommandShortcut>⌘K</CommandShortcut>
      </button>

      <CommandDialog
        open={open}
        onOpenChange={setOpen}
        title="Search Recipes"
        description="Find a recipe by name, category, ingredient or step"
        shouldFilter={false}
        // Fixed top edge: a centered box would jump as the result count changes.
        className="top-[10dvh] translate-y-0"
      >
        <RecipeSearchPanel
          index={index}
          fullSearch={fullSearch}
          failed={failed}
          onSelect={handleSelect}
        />
      </CommandDialog>
    </>
  );
}

interface RecipeSearchPanelProps {
  index: RecipeIndexEntry[];
  fullSearch: Search | null;
  failed: boolean;
  onSelect: (slug: string) => void;
}

function RecipeSearchPanel({ index, fullSearch, failed, onSelect }: RecipeSearchPanelProps) {
  const [query, setQuery] = useState("");
  const nameSearch = useMemo(() => createRecipeSearch(index, null), [index]);
  const search = fullSearch ?? nameSearch;
  const results = useMemo(() => search(query), [search, query]);

  const typed = query.trim() !== "";
  const loading = !fullSearch && !failed;
  const { names, ingredients, steps, correctedQuery } = results;
  const nothing = names.length + ingredients.length + steps.length === 0;

  return (
    <>
      <CommandInput
        placeholder="Search by name or ingredient…"
        onValueChange={setQuery}
        className="text-base"
      />
      <CommandList className="max-h-[min(60dvh,28rem)]">
        <div role="status" className="px-4 text-sm text-muted-foreground [&>p]:pt-3">
          {typed && loading && <p>Looking through the ingredients…</p>}
          {failed && (
            <p>
              Ingredients aren&rsquo;t available right now, so this is only looking at names.
            </p>
          )}
          {correctedQuery && !nothing && (
            <p>
              Showing results for{" "}
              <strong className="font-semibold text-foreground">{correctedQuery}</strong>
            </p>
          )}
          {typed && !loading && nothing && (
            <p className="pb-6 pt-6! text-center text-base text-foreground">No recipes found.</p>
          )}
        </div>
        <RecipeGroup heading={typed ? "By name" : "Recipes"} hits={names} onSelect={onSelect} />
        <RecipeGroup
          heading="By ingredient"
          label="Ingredient"
          hits={ingredients}
          max={MAX_TEXT_MATCHES}
          onSelect={onSelect}
        />
        <RecipeGroup
          heading="In the steps"
          label="Step"
          hits={steps}
          max={MAX_TEXT_MATCHES}
          onSelect={onSelect}
        />
      </CommandList>
    </>
  );
}

interface RecipeGroupProps {
  heading: string;
  label?: string;
  hits: RecipeHit[];
  max?: number;
  onSelect: (slug: string) => void;
}

function RecipeGroup({ heading, label, hits, max = Infinity, onSelect }: RecipeGroupProps) {
  if (hits.length === 0) return null;
  return (
    <CommandGroup heading={heading}>
      {hits.slice(0, max).map((hit) => (
        <CommandItem
          key={hit.slug}
          value={hit.slug}
          onSelect={() => onSelect(hit.slug)}
          className="group/recipe flex min-h-11 cursor-pointer flex-col items-stretch gap-1 py-3"
        >
          <span className="flex items-center justify-between gap-4">
            <span data-testid="recipe-title" className="text-base text-foreground">
              {hit.title}
            </span>
            <span className="shrink-0 text-xs text-muted-foreground group-data-[selected=true]/recipe:text-accent-foreground">
              {hit.category}
            </span>
          </span>
          {hit.reason && (
            <span className="text-sm text-muted-foreground group-data-[selected=true]/recipe:text-accent-foreground">
              {`${label}: ${hit.reason}`}
            </span>
          )}
        </CommandItem>
      ))}
      {hits.length > max && (
        <p className="px-2 py-3 text-sm text-muted-foreground">
          {`Showing the first ${max} of ${hits.length}. Add another word to narrow it down.`}
        </p>
      )}
    </CommandGroup>
  );
}
