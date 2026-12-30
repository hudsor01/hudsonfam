"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type Dispatch,
  type RefObject,
  type SetStateAction,
} from "react";
import { flushSync } from "react-dom";
import { NODE_W, NODE_H, lifespan, type FamilyData } from "@/lib/family-tree/tree";
import type { FamilyLayout, FamilyNode } from "@/lib/family-tree/family";
import {
  MIN_READABLE_K,
  cardInView,
  centredOn,
  fitView,
  openingView,
  type ChartTrack,
  type View,
} from "./view";

interface Props {
  layout: FamilyLayout;
  selectedId: string | null;
  onSelect: (id: string) => void;
  /** A click or tap on the empty part of the chart. */
  onClear: () => void;
  /** Goes deep enough to draw this person's parents. */
  onShowParents: (id: string) => void;
  /** Held by the page, so the chart comes back as it was left after another tab. */
  view: View;
  setView: Dispatch<SetStateAction<View>>;
  trackRef: RefObject<ChartTrack>;
  /** Everyone, as last saved: a new copy means the tree was edited. */
  people: FamilyData["people"];
}

/** Below this, someone picked by name is hard to make out on their card... */
const MIN_PICKED_K = 0.6;
/** ...so the chart comes in this close to them. */
const PICKED_K = 0.9;
/** Wheel events this close together are one movement of the hand. */
const SAME_SWIPE_MS = 200;

export default function FamilyChart({
  layout,
  selectedId,
  onSelect,
  onClear,
  onShowParents,
  view,
  setView,
  trackRef,
  people,
}: Props) {
  // Children grouped by the exact set of parents they share, so one bracket is
  // drawn per couple rather than one line per child.
  const families = useMemo(() => {
    const m = new Map<string, { key: string; parents: FamilyNode[]; children: FamilyNode[] }>();
    for (const n of layout.nodes) {
      if (!n.parents.length) continue;
      const key = [...n.parents].sort().join("+");
      let f = m.get(key);
      if (!f) {
        f = {
          key,
          parents: n.parents.map((id) => layout.byId.get(id)!).filter(Boolean),
          children: [],
        };
        m.set(key, f);
      }
      f.children.push(n);
    }
    return [...m.values()].filter((f) => f.parents.length > 0);
  }, [layout]);
  const wrapRef = useRef<HTMLDivElement>(null);

  /** The card under the pointer or focus, named in full when the cards are too small to read. */
  const [pointedAt, setPointedAt] = useState<string | null>(null);
  const [isDragging, setDragging] = useState(false);
  /** The card last reached from the keyboard, and who was open at the time. */
  const [focused, setFocused] = useState<{ id: string; open: string | null } | null>(null);
  /** On paper the chart is drawn whole, whatever part of it is on screen. */
  const [isPrinting, setPrinting] = useState(false);
  /** Fingers or mouse buttons currently down, by pointer id. */
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  /** How far this press has moved, so the end of a drag is not taken as a click. */
  const travel = useRef(0);
  /** The card last clicked here: its reader can see it, so the zoom is left alone. */
  const clicked = useRef<string | null>(null);
  /** Whose parents were just asked for, and whether from the keyboard. */
  const raised = useRef<{ id: string; keyboard: boolean } | null>(null);

  /** Put the view back where it belongs, unless the reader has moved it. */
  const refresh = useCallback(() => {
    const el = wrapRef.current;
    const { mode } = trackRef.current;
    if (!el || mode === "moved") return;
    setView((mode === "fit" ? fitView : openingView)(layout, el.clientWidth, el.clientHeight));
  }, [layout, setView, trackRef]);

  const fitAll = () => {
    trackRef.current.mode = "fit";
    refresh();
  };

  /**
   * Bring someone into view, and close enough to read unless `keepZoom`. Leaves
   * the chart still if they can already be seen.
   */
  const reveal = useCallback(
    (id: string, keepZoom: boolean) => {
      const el = wrapRef.current;
      const node = layout.byId.get(id);
      if (!el || !node) return;
      const { clientWidth: w, clientHeight: h } = el;
      const seen = (v: View) =>
        cardInView(v, node, w, h) && (keepZoom || v.k >= MIN_PICKED_K);
      const track = trackRef.current;
      if (track.mode === "fit" && keepZoom) return; // everyone is on screen
      if (track.mode !== "moved") {
        if (seen((track.mode === "fit" ? fitView : openingView)(layout, w, h))) return;
      }
      track.mode = "moved";
      setView((v) => {
        if (seen(v)) return v;
        return centredOn(keepZoom ? v.k : Math.max(v.k, PICKED_K), node, w, h);
      });
    },
    [layout, setView, trackRef],
  );

  /** A change of depth moves the cards: hold the one nearest the middle of the screen still. */
  const holdStill = useCallback(
    (before: FamilyLayout) => {
      const el = wrapRef.current;
      if (!el) return;
      const { clientWidth: w, clientHeight: h } = el;
      setView((v) => {
        const x = (w / 2 - v.x) / v.k - NODE_W / 2;
        const y = (h / 2 - v.y) / v.k - NODE_H / 2;
        const away = (n: FamilyNode) => Math.hypot(n.x - x, n.y - y);
        const from = before.nodes
          .filter((n) => layout.byId.has(n.person.id))
          .reduce<FamilyNode | null>((a, b) => (a && away(a) <= away(b) ? a : b), null);
        const to = from && layout.byId.get(from.person.id);
        if (!to) return v;
        const next = { k: v.k, x: v.x + (from.x - to.x) * v.k, y: v.y + (from.y - to.y) * v.k };
        return cardInView(next, to, w, h) ? next : centredOn(v.k, to, w, h);
      });
    },
    [layout, setView],
  );

  /** Their parents have just been drawn above them: show both rows, and go to one if by keyboard. */
  const showRaised = useCallback(() => {
    const el = wrapRef.current;
    const from = raised.current;
    raised.current = null;
    const node = from && layout.byId.get(from.id);
    if (!el || !node) return false;
    const parent = layout.nodes.find((n) => node.parents.includes(n.person.id));
    if (trackRef.current.mode !== "fit") {
      trackRef.current.mode = "moved";
      const between = { x: node.x, y: (node.y + (parent ?? node).y) / 2 };
      setView((v) => centredOn(v.k, between, el.clientWidth, el.clientHeight));
    }
    if (from.keyboard && parent) focusPerson(el, parent.person.id);
    return trackRef.current.mode === "moved";
  }, [layout, setView, trackRef]);

  // A new depth settles an untouched view again and refits a fitted one, and
  // holds a view the reader has moved as still as it can.
  useEffect(() => {
    const track = trackRef.current;
    const before = track.drawn;
    track.drawn = layout;
    // The person the chart had gone to is no longer on it: start over.
    if (track.revealed && !layout.byId.has(track.revealed)) track.mode = "opening";
    if (showRaised()) return;
    if (track.mode === "moved" && before && before !== layout) holdStill(before);
    else refresh();
  }, [layout, refresh, holdStill, showRaised, trackRef]);

  // So does a resize, and opening the side panel is one. A view the reader has
  // moved stays, unless that would push whoever is open off the chart.
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    let last = { w: el.clientWidth, h: el.clientHeight };
    const ro = new ResizeObserver(() => {
      const before = last;
      const now = { w: el.clientWidth, h: el.clientHeight };
      if (!now.w || !now.h) return; // hidden for a moment, not resized
      last = now;
      if (trackRef.current.mode !== "moved") return refresh();
      const open = selectedId ? layout.byId.get(selectedId) : undefined;
      if (!open) return;
      setView((v) =>
        cardInView(v, open, before.w, before.h) && !cardInView(v, open, now.w, now.h)
          ? centredOn(v.k, open, now.w, now.h)
          : v,
      );
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [layout, selectedId, refresh, setView, trackRef]);

  // After the view settles, so someone picked in the People tab is on screen at
  // once. Once per pick: a change of depth must not jump back to them.
  useEffect(() => {
    const track = trackRef.current;
    // An edit can move everyone, so whoever is open is found again.
    if (track.people && track.people !== people) track.revealed = null;
    track.people = people;
    if (!selectedId) track.revealed = null;
    else if (track.revealed !== selectedId && layout.byId.has(selectedId)) {
      track.revealed = selectedId;
      reveal(selectedId, clicked.current === selectedId);
    }
    clicked.current = null;
  }, [selectedId, layout, people, reveal, trackRef]);

  /** Zoom by a factor, keeping the point (px, py) of the chart area still. */
  const zoomAt = useCallback((px: number, py: number, factor: number) => {
    trackRef.current.mode = "moved";
    setView((v) => {
      // Fit can go below 0.12 on a small screen; never jump back in from there.
      const k = Math.min(2.5, Math.max(Math.min(0.12, v.k), v.k * factor));
      const ratio = k / v.k;
      return { k, x: px - (px - v.x) * ratio, y: py - (py - v.y) * ratio };
    });
  }, [setView, trackRef]);

  // Attached by hand: React's own wheel listeners are passive, so
  // preventDefault would fail and the page would scroll while zooming.
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const zoomHere = (e: { clientX: number; clientY: number }, factor: number) => {
      const rect = el.getBoundingClientRect();
      zoomAt(e.clientX - rect.left, e.clientY - rect.top, factor);
    };
    /** Decided by how a swipe starts, so it doesn't turn into a zoom half way. */
    let swipe = { sideways: false, at: 0 };
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      // Pinching a trackpad arrives as a wheel with Ctrl held, in small steps.
      if (e.ctrlKey) {
        const step = Math.max(-0.4, Math.min(0.4, e.deltaY * 0.01));
        return zoomHere(e, Math.exp(-step));
      }
      const same = e.timeStamp - swipe.at < SAME_SWIPE_MS;
      const sideways = same ? swipe.sideways : Math.abs(e.deltaX) > Math.abs(e.deltaY);
      swipe = { sideways, at: e.timeStamp };
      if (!sideways) return zoomHere(e, Math.exp(-e.deltaY * 0.0014));
      trackRef.current.mode = "moved";
      setView((v) => ({ ...v, x: v.x - e.deltaX, y: v.y - e.deltaY }));
    };
    // Safari on a Mac reports a trackpad pinch this way instead. On an iPhone it
    // does so as well as the fingers, which are followed below.
    let scale = 1;
    const onGesture = (e: Event) => {
      e.preventDefault();
      const pinch = e as MouseEvent & { scale: number };
      if (e.type === "gesturechange" && pointers.current.size === 0) zoomHere(pinch, pinch.scale / scale);
      scale = pinch.scale;
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    el.addEventListener("gesturestart", onGesture);
    el.addEventListener("gesturechange", onGesture);
    return () => {
      el.removeEventListener("wheel", onWheel);
      el.removeEventListener("gesturestart", onGesture);
      el.removeEventListener("gesturechange", onGesture);
    };
  }, [zoomAt, setView, trackRef]);

  useEffect(() => {
    const sheet = document.documentElement.classList;
    const start = () => {
      sheet.add("printing-tree");
      flushSync(() => setPrinting(true));
    };
    const end = () => {
      sheet.remove("printing-tree");
      setPrinting(false);
    };
    window.addEventListener("beforeprint", start);
    window.addEventListener("afterprint", end);
    return () => {
      window.removeEventListener("beforeprint", start);
      window.removeEventListener("afterprint", end);
    };
  }, []);

  // One stop for Tab in the whole chart; the arrow keys move between cards.
  const tabStop =
    [focused?.open === selectedId ? focused?.id : null, selectedId].find(
      (id) => id && layout.byId.has(id),
    ) ?? layout.nodes.find((n) => n.isRoot)?.person.id;

  const onKeyDown = (e: React.KeyboardEvent) => {
    const from = layout.byId.get((e.target as Element).getAttribute("data-person") ?? "");
    if (!from || e.altKey || e.ctrlKey || e.metaKey) return;
    const to = neighbour(layout, from, e.key);
    if (to === undefined) return;
    e.preventDefault();
    if (to) focusPerson(wrapRef.current, to.person.id);
    else if (e.key === "ArrowUp" && hasHiddenParents(from)) showParents(from.person.id, true);
  };

  /** The tree goes further back than the chosen depth draws. */
  const hasHiddenParents = ({ person }: FamilyNode) =>
    [person.father, person.mother].some((id) => id && people[id] && !layout.byId.has(id));
  const showParents = (id: string, keyboard = false) => {
    raised.current = { id, keyboard };
    onShowParents(id);
  };

  const onPointerDown = (e: React.PointerEvent) => {
    // Only the main button drags. On a Mac, Ctrl with it is a right click.
    if (e.button !== 0 || (e.pointerType === "mouse" && e.ctrlKey)) return;
    (e.target as Element).setPointerCapture?.(e.pointerId);
    if (pointers.current.size === 0) travel.current = 0;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    setDragging(true);
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const from = pointers.current.get(e.pointerId);
    const el = wrapRef.current;
    if (!from || !el) return;
    const to = { x: e.clientX, y: e.clientY };
    travel.current += Math.hypot(to.x - from.x, to.y - from.y);
    pointers.current.set(e.pointerId, to);

    // A second finger down: pinch to zoom around the other one.
    const other = [...pointers.current].find(([id]) => id !== e.pointerId)?.[1];
    if (other) {
      const before = Math.hypot(from.x - other.x, from.y - other.y);
      const after = Math.hypot(to.x - other.x, to.y - other.y);
      const rect = el.getBoundingClientRect();
      if (before > 0) zoomAt(other.x - rect.left, other.y - rect.top, after / before);
      return;
    }
    trackRef.current.mode = "moved";
    setView((v) => ({ ...v, x: v.x + to.x - from.x, y: v.y + to.y - from.y }));
  };
  const endDrag = (e: React.PointerEvent) => {
    pointers.current.delete(e.pointerId);
    if (pointers.current.size === 0) setDragging(false);
  };

  const zoomBy = (f: number) => {
    const el = wrapRef.current;
    if (el) zoomAt(el.clientWidth / 2, el.clientHeight / 2, f);
  };

  const named =
    pointedAt && !isDragging && view.k < MIN_READABLE_K ? layout.byId.get(pointedAt) : undefined;

  return (
    <div className="relative h-full w-full overflow-hidden bg-canvas print:h-auto">
      {/* Dot grid, drawn as an SVG pattern: the site allows no CSS gradients. */}
      <svg aria-hidden="true" className="no-print pointer-events-none absolute inset-0 h-full w-full opacity-[0.55]">
        <pattern id="tree-grid" width="28" height="28" patternUnits="userSpaceOnUse">
          <circle cx="1" cy="1" r="1" fill="var(--tree-grid)" />
        </pattern>
        <rect width="100%" height="100%" fill="url(#tree-grid)" />
      </svg>

      <div
        ref={wrapRef}
        className={`absolute inset-y-0 left-0 right-12 print:static print:mt-6 ${isDragging ? "cursor-grabbing" : "cursor-grab"}`}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onPointerLeave={endDrag}
        onClickCapture={(e) => {
          // Letting go after a drag still fires a click on the card underneath.
          if (travel.current > 5) e.stopPropagation();
        }}
        onClick={onClear}
        onKeyDown={onKeyDown}
      >
        <svg
          className="h-full w-full print:h-auto print:max-h-[6.5in]"
          role="tree"
          aria-label="Hudson family tree. Use the arrow keys to move between people."
          viewBox={isPrinting ? `-4 -4 ${layout.width + 8} ${layout.height + 8}` : undefined}
        >
          <g
            transform={
              isPrinting ? undefined : `translate(${view.x},${view.y}) scale(${view.k})`
            }
          >
            {/* Connectors first, so the cards sit on top of them.

                One bracket per couple, never a line per child. Routing each
                child separately to its own parent put every horizontal jog at
                the same height, and those segments ran together into what
                looked like a single bus — as though every parent in the row
                shared every child below it. A bracket cannot be misread: one
                trunk leaves one couple, and the bar above the children spans
                only that couple's own. */}
            <g fill="none" strokeLinecap="round">
              {families.map((f, i) => {
                const parentBottom = Math.max(...f.parents.map((p) => p.y + NODE_H));
                const coupleY = parentBottom + 16;
                // Stagger so two families side by side never share a bar line.
                const busY = parentBottom + 38 + (i % 3) * 7;
                const childTop = Math.min(...f.children.map((c) => c.y));
                const cx = (n: FamilyNode) => n.x + NODE_W / 2;
                const trunkX =
                  f.parents.reduce((a, p) => a + cx(p), 0) / f.parents.length;
                const barFrom = Math.min(...f.children.map(cx));
                const barTo = Math.max(...f.children.map(cx));

                // One neutral colour throughout: the chart draws kinship, not
                // how well attested it is. The evidence sits in each person's panel.

                const trunkStroke = "var(--text-dim)";
                const dim = 0.62;

                return (
                  <g key={f.key}>
                    {/* Each parent drops to the couple line. */}
                    {f.parents.map((p) => (
                      <path
                        key={p.person.id}
                        d={`M${cx(p)},${p.y + NODE_H} V${coupleY}`}
                        stroke={trunkStroke}
                        strokeOpacity={dim}
                        strokeWidth={1.75}
                      />
                    ))}
                    {/* The couple line itself, where both parents are known.
                        Dashed on purpose: a pedigree puts each parent at the
                        centre of their own ancestor fan, so a husband with
                        eight traced generations and a wife with two end up far
                        apart and the line between them is long. Solid, that
                        length reads as a sibling bar feeding the row below;
                        dashed, it reads as what it is — a marriage. */}
                    {f.parents.length > 1 && (
                      <path
                        d={`M${Math.min(...f.parents.map(cx))},${coupleY} H${Math.max(
                          ...f.parents.map(cx),
                        )}`}
                        stroke={trunkStroke}
                        strokeOpacity={dim * 0.75}
                        strokeWidth={1.5}
                        strokeDasharray="7 6"
                      />
                    )}
                    {/* One trunk down from the couple, then the sibling bar. */}
                    <path
                      d={`M${trunkX},${coupleY} V${busY} M${Math.min(
                        barFrom,
                        trunkX,
                      )},${busY} H${Math.max(barTo, trunkX)}`}
                      stroke={trunkStroke}
                      strokeOpacity={dim}
                      strokeWidth={2}
                    />
                    {/* A short drop to each child. */}
                    {f.children.map((c) => (
                      <path
                        key={c.person.id}
                        d={`M${cx(c)},${busY} V${childTop}`}
                        stroke={trunkStroke}
                        strokeOpacity={dim}
                        strokeWidth={1.75}
                      />
                    ))}
                  </g>
                );
              })}
            </g>

            {layout.nodes.map((n) => (
              <PersonCard
                key={n.person.id}
                node={n}
                selected={selectedId === n.person.id}
                tabStop={tabStop === n.person.id}
                onFocus={(id) => setFocused({ id, open: selectedId })}
                onSelect={(id) => {
                  clicked.current = id;
                  onSelect(id);
                }}
                onReveal={(id) => reveal(id, true)}
                onPoint={setPointedAt}
                onShowParents={hasHiddenParents(n) ? () => showParents(n.person.id) : undefined}
              />
            ))}
          </g>
        </svg>
      </div>

      {named && (
        <div
          aria-hidden="true"
          className="no-print pointer-events-none absolute w-max max-w-56 -translate-x-1/2 -translate-y-full rounded-md border border-line bg-paper px-2.5 py-1.5 text-center text-[0.8125rem] text-ink shadow-card"
          // Kept clear of the edges, where half of it would be cut off.
          style={{
            left: `clamp(7.5rem, ${view.x + (named.x + NODE_W / 2) * view.k}px, calc(100% - 7.5rem))`,
            top: `max(3.75rem, ${view.y + named.y * view.k - 6}px)`,
          }}
        >
          <p className="font-semibold">{named.person.name}</p>
          {lifespan(named.person) && (
            <p className="text-xs text-muted-foreground">{lifespan(named.person)}</p>
          )}
        </div>
      )}

      {/* A strip of their own, so they never cover a card. The buttons sit high
          enough to clear the floating "My Menu" button, except on a phone with
          the panel below, where there is little height and the button is further down. */}
      <div
        className={`no-print absolute inset-y-0 right-0 flex w-12 flex-col items-center justify-end gap-1.5 border-l border-line bg-canvas pb-10 ${
          selectedId ? "max-lg:portrait:pb-2" : ""
        }`}
      >
        <ControlBtn onClick={() => zoomBy(1.3)} label="Zoom in">+</ControlBtn>
        <ControlBtn onClick={() => zoomBy(1 / 1.3)} label="Zoom out">
          −
        </ControlBtn>
        <ControlBtn onClick={fitAll} label="Fit the whole tree on screen">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
            <path d="M3 9V3h6M21 9V3h-6M3 15v6h6M21 15v6h-6" />
          </svg>
        </ControlBtn>
      </div>

      {/* No longer needed once someone is open, when the chart has less room. */}
      <p
        hidden={selectedId !== null}
        className="no-print pointer-events-none absolute bottom-3 left-3 mr-14 rounded-md bg-canvas/95 px-2 py-1 text-[0.6875rem] text-muted-foreground"
      >
        <span className="pointer-coarse:hidden">
          Drag to pan · scroll to zoom · click anyone for their sources
        </span>
        <span className="hidden pointer-coarse:inline">
          Drag to move · pinch to zoom · tap a name
        </span>
      </p>
    </div>
  );
}

/** Moves the keyboard to someone's card, or to their row in the People tab. */
export function focusPerson(within: Element | null, id: string) {
  within
    ?.querySelector<HTMLElement | SVGElement>(`[data-person="${CSS.escape(id)}"]`)
    ?.focus({ preventScroll: true });
}

/**
 * Who an arrow key leads to: up to a parent, down to a child, sideways along the
 * row. Null when there is no one that way, undefined for any other key.
 */
function neighbour(layout: FamilyLayout, from: FamilyNode, key: string) {
  const nearest = (nodes: FamilyNode[]) =>
    nodes.reduce<FamilyNode | null>(
      (a, b) => (a && Math.abs(a.x - from.x) <= Math.abs(b.x - from.x) ? a : b),
      null,
    );
  const row = (side: (n: FamilyNode) => boolean) =>
    nearest(layout.nodes.filter((n) => n.depth === from.depth && side(n)));
  switch (key) {
    case "ArrowUp":
      return nearest(layout.nodes.filter((n) => from.parents.includes(n.person.id)));
    case "ArrowDown":
      return nearest(layout.nodes.filter((n) => n.parents.includes(from.person.id)));
    case "ArrowLeft":
      return row((n) => n.x < from.x);
    case "ArrowRight":
      return row((n) => n.x > from.x);
  }
}

function ControlBtn({
  children,
  onClick,
  label,
}: {
  children: React.ReactNode;
  onClick: () => void;
  label: string;
}) {
  return (
    <button
      onClick={onClick}
      aria-label={label}
      title={label}
      className="grid h-8 w-8 place-items-center rounded-md border border-line bg-paper text-sm text-ink transition hover:border-brand"
    >
      {children}
    </button>
  );
}

function PersonCard({
  node,
  selected,
  tabStop,
  onSelect,
  onFocus,
  onReveal,
  onPoint,
  onShowParents,
}: {
  node: FamilyNode;
  selected: boolean;
  tabStop: boolean;
  onSelect: (id: string) => void;
  onFocus: (id: string) => void;
  onReveal: (id: string) => void;
  onPoint: (id: string | null) => void;
  /** Set when their parents are in the tree but not drawn. */
  onShowParents?: () => void;
}) {
  const { person } = node;
  const dates = lifespan(person);
  const stripe =
    person.sex === "M" ? "fill-male" : person.sex === "F" ? "fill-female" : "fill-dim";

  // Third line: who they married, and nothing else. A card does not say how
  // its subject relates to Richard — that would make one person the centre of
  // everyone else's entry.
  const caption = person.spouse ? `Married ${person.spouse}` : "";
  const birthSurname = person.birthName?.split(" ").at(-1);

  return (
    <g
      transform={`translate(${node.x},${node.y})`}
      onClick={(e) => {
        e.stopPropagation();
        onSelect(person.id);
      }}
      className="cursor-pointer"
      data-person={person.id}
      tabIndex={tabStop ? 0 : -1}
      role="treeitem"
      aria-selected={selected}
      aria-level={node.depth + 1}
      aria-label={[
        person.name,
        dates,
        birthSurname && `born ${birthSurname}`,
        caption,
        onShowParents && "press the up arrow for their parents",
      ]
        .filter(Boolean)
        .join(", ")}
      onFocus={(e) => {
        onFocus(person.id);
        // Tabbing can land on a card that is off screen; a click cannot.
        if (!e.currentTarget.matches(":focus-visible")) return;
        onReveal(person.id);
        onPoint(person.id);
      }}
      onBlur={() => onPoint(null)}
      onPointerEnter={() => onPoint(person.id)}
      onPointerLeave={() => onPoint(null)}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onSelect(person.id);
        }
      }}
    >
      <rect
        width={NODE_W}
        height={NODE_H}
        rx={10}
        className={selected ? "fill-paper stroke-brand" : "fill-paper stroke-line"}
        strokeWidth={selected ? 2.25 : 1.25}
      />
      {/* Sex stripe down the left edge; neutral where no source states it. */}
      <path
        d={`M0,10 a10,10 0 0 1 10,-10 h0 v${NODE_H} h0 a10,10 0 0 1 -10,-10 z`}
        className={stripe}
      />

      <text x={22} y={25} className="fill-ink text-[13px] font-semibold">
        {cardName(person.name)}
      </text>
      {/* The birth surname rides on the dates line rather than sitting in the
          bottom corner, where a long relationship label ran into it. Spelled
          out as "born X": the genealogical né/née is shorter, but it asks the
          reader to know a French abbreviation and to notice an accent that
          changes with sex. */}
      {(dates || birthSurname) && (
        <text x={22} y={42} className="fill-muted-foreground text-[11px]">
          {dates}
          {birthSurname && (
            <>
              {dates ? "  ·  born " : "born "}
              {truncate(birthSurname, 14)}
            </>
          )}
        </text>
      )}
      {caption && (
        <text x={22} y={57} className="fill-muted-foreground text-[11px]">
          {truncate(caption, 30)}
        </text>
      )}

      {/* Only in the top row, which has nothing above it. The keyboard has the
          up arrow for this, so the chart stays one stop for Tab. */}
      {onShowParents && (
        <g
          aria-hidden="true"
          data-parents-of={person.id}
          className="group no-print"
          // Or the press would focus the card, and ring it as if it were chosen.
          onMouseDown={(e) => e.preventDefault()}
          onClick={(e) => {
            e.stopPropagation();
            onShowParents();
          }}
        >
          <title>{`Show the parents of ${person.name}`}</title>
          <rect x={NODE_W / 2 - 62} y={-50} width={124} height={50} fill="transparent" />
          <path d={`M${NODE_W / 2},-10 V0`} stroke="var(--text-dim)" strokeOpacity={0.62} strokeWidth={1.75} />
          <rect
            x={NODE_W / 2 - 46}
            y={-36}
            width={92}
            height={26}
            rx={13}
            className="fill-paper stroke-line group-hover:stroke-brand"
            strokeWidth={1.25}
          />
          <path
            d={`M${NODE_W / 2 - 33},-20.5 l4.5,-4.5 l4.5,4.5`}
            fill="none"
            stroke="currentColor"
            strokeWidth={1.75}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <text x={NODE_W / 2 - 17} y={-18.5} className="fill-ink text-[13px] font-medium">
            Parents
          </text>
        </g>
      )}
    </g>
  );
}

/**
 * A name that fits the card. Long ones lose their middle names to initials, not
 * their ending, where a "III" cut to "I…" would name someone else. The full name
 * is in the panel and the label.
 */
function cardName(name: string) {
  if (fitsCard(name)) return name;
  const parts = name.split(" ");
  const short = parts.map((w, i) =>
    i > 0 && i < parts.length - 2 && /^[A-Z][a-z]+$/.test(w) ? `${w[0]}.` : w,
  );
  let text = short.join(" ");
  if (fitsCard(text)) return text;
  while (!fitsCard(`${text}…`)) text = text.slice(0, -1);
  return `${text}…`;
}

/** Judged from rough letter widths, as the server can't measure text. */
function fitsCard(name: string) {
  const ems = [...name].reduce((sum, c) => {
    if (/[iljtfrI.,'\u2019 ]/.test(c)) return sum + 0.33;
    if (/[mwMW]/.test(c)) return sum + 0.9;
    return sum + (/[A-Z]/.test(c) ? 0.69 : 0.59);
  }, 0);
  return ems * 13 <= NODE_W - 22 - 10;
}

function truncate(s: string, n: number) {
  return s.length > n ? s.slice(0, n - 1) + "…" : s;
}
