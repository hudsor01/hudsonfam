"use client";

import {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  useMemo,
} from "react";
import { toast } from "sonner";
import { MENU_MAX_ITEMS, MENU_TRIMMED_MESSAGE, isMenuSlug } from "@/lib/menu-limits";

export interface MenuItem {
  slug: string;
  title: string;
  category: string;
}

interface MenuContextValue {
  items: MenuItem[];
  add: (item: MenuItem) => void;
  remove: (slug: string) => void;
  clear: () => void;
  has: (slug: string) => boolean;
  count: number;
  isFull: boolean;
}

const STORAGE_KEY = "hudson-menu";

// One toast id, so a double-run effect (React Strict Mode) still shows one toast.
const TRIMMED_TOAST_ID = "menu-trimmed";

const EMPTY_LOAD = { items: [] as MenuItem[], trimmed: false };

/** Stored items, sanitized; `trimmed` when valid items past the cap were dropped. */
function loadFromStorage(): { items: MenuItem[]; trimmed: boolean } {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return EMPTY_LOAD;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return EMPTY_LOAD;
    // Validate shape: each entry must have string slug, title, category
    const valid = parsed.filter(
      (item): item is MenuItem =>
        item !== null &&
        typeof item === "object" &&
        typeof item.slug === "string" &&
        isMenuSlug(item.slug) &&
        typeof item.title === "string" &&
        typeof item.category === "string"
    );
    // Dedupe by slug (first occurrence wins), then cap at the server's bound.
    const seen = new Set<string>();
    const unique: MenuItem[] = [];
    for (const item of valid) {
      if (seen.has(item.slug)) continue;
      // A distinct valid item past the cap: the saved menu is being trimmed.
      if (unique.length >= MENU_MAX_ITEMS) return { items: unique, trimmed: true };
      seen.add(item.slug);
      unique.push(item);
    }
    return { items: unique, trimmed: false };
  } catch {
    return EMPTY_LOAD;
  }
}

const MenuContext = createContext<MenuContextValue | null>(null);

export function MenuProvider({ children }: { children: React.ReactNode }) {
  // Always empty on server; hydrated in useEffect to avoid SSR hydration mismatch.
  const [items, setItems] = useState<MenuItem[]>([]);
  const [hydrated, setHydrated] = useState(false);

  // Hydrate from localStorage after first mount only (SSR-safe).
  // Canonical pattern: state empty on server (avoids hydration mismatch),
  // populated client-side in useEffect. The react-hooks/set-state-in-effect
  // rule is overly broad here — this is the only valid approach for SSR-safe
  // localStorage hydration (same pattern as recipe-checklist.tsx in plan 31-02).
  useEffect(() => {
    const loaded = loadFromStorage();
    /* eslint-disable react-hooks/set-state-in-effect */
    setItems(loaded.items);
    setHydrated(true);
    /* eslint-enable react-hooks/set-state-in-effect */
    // 50 IN-07: the trimmed list is saved back below, so this shows once.
    if (loaded.trimmed) toast.warning(MENU_TRIMMED_MESSAGE, { id: TRIMMED_TOAST_ID });
  }, []);

  // Persist on every change after hydration.
  useEffect(() => {
    if (!hydrated) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
    } catch {
      // Storage write failure (private mode quota exceeded etc.) — silently ignore.
    }
  }, [items, hydrated]);

  const add = useCallback((item: MenuItem) => {
    setItems((prev) => {
      if (!isMenuSlug(item.slug)) return prev;
      if (prev.length >= MENU_MAX_ITEMS) return prev;
      if (prev.some((i) => i.slug === item.slug)) return prev;
      return [...prev, item];
    });
  }, []);

  const remove = useCallback((slug: string) => {
    setItems((prev) => prev.filter((i) => i.slug !== slug));
  }, []);

  const clear = useCallback(() => {
    setItems([]);
  }, []);

  // `has` legitimately changes with items, so it carries an [items] dep.
  const has = useCallback(
    (slug: string) => items.some((i) => i.slug === slug),
    [items]
  );

  // Memoize the context value so a re-render of the provider for an unrelated
  // reason doesn't recreate the value object (which would force every consumer
  // to re-render even when items haven't changed). add/remove/clear are stable
  // (functional setState, []-dep), so the value identity only changes when
  // items (and thus has) change. Note: when items DO change, all context
  // consumers re-render regardless of memoization — that is inherent to
  // context and useMemo cannot prevent it. This memo only guards against
  // value-identity churn caused by unrelated provider re-renders.
  const value = useMemo<MenuContextValue>(
    () => ({
      items,
      add,
      remove,
      clear,
      has,
      count: items.length,
      isFull: items.length >= MENU_MAX_ITEMS,
    }),
    [items, add, remove, clear, has]
  );

  return <MenuContext.Provider value={value}>{children}</MenuContext.Provider>;
}

export function useMenu(): MenuContextValue {
  const ctx = useContext(MenuContext);
  if (!ctx) {
    throw new Error("useMenu must be used within a MenuProvider");
  }
  return ctx;
}
