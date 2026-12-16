import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, act, cleanup } from '@testing-library/react';
import type { DndContextProps, DragEndEvent } from '@dnd-kit/core';

// Keyboard reordering (WCAG 2.1.1). dnd-kit's KeyboardSensor calls
// preventDefault() on the Space/Enter key that starts a drag, so every
// keyboard drag reaches the Sortable with `activatorEvent.defaultPrevented`
// true. The Sortable used to treat that as "cancelled" and drop the move
// (pointer drags were fine). happy-dom has no layout for dnd-kit's keyboard
// coordinate maths, so these tests capture the DndContext handlers and feed
// them the events dnd-kit produces; the real keyboard path is checked in a
// browser (47-19 UAT).

const captured = vi.hoisted(() => ({ props: null as DndContextProps | null }));

vi.mock('@dnd-kit/core', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@dnd-kit/core')>();
  function CapturingDndContext(props: DndContextProps) {
    captured.props = props;
    return <actual.DndContext {...props} />;
  }
  return { ...actual, DndContext: CapturingDndContext };
});

import {
  Sortable,
  SortableContent,
  SortableItem,
  SortableItemHandle,
} from '@/components/ui/sortable';

const ITEMS = ['a', 'b', 'c'];

function renderSortable(onValueChange = vi.fn()) {
  render(
    <Sortable value={ITEMS} onValueChange={onValueChange} orientation="mixed">
      <SortableContent>
        {ITEMS.map((id) => (
          <SortableItem key={id} value={id}>
            <SortableItemHandle aria-label={`Move ${id}`}>{id}</SortableItemHandle>
          </SortableItem>
        ))}
      </SortableContent>
    </Sortable>,
  );
  return onValueChange;
}

function keyboardActivator(code: 'Space' | 'Enter'): KeyboardEvent {
  const ev = new KeyboardEvent('keydown', { code, cancelable: true });
  ev.preventDefault(); // what KeyboardSensor's activator does
  return ev;
}

function pointerActivator(): Event {
  return new MouseEvent('mousedown', { cancelable: true });
}

function dragEnd(activeId: string, overId: string | null, activatorEvent: Event): DragEndEvent {
  return {
    active: { id: activeId },
    over: overId ? { id: overId } : null,
    activatorEvent,
    collisions: null,
    delta: { x: 0, y: 0 },
  } as unknown as DragEndEvent;
}

afterEach(() => {
  captured.props = null;
  cleanup();
});

describe('Sortable drop handling', () => {
  it('commits a keyboard drop (Space start) even though the activator event is default-prevented', () => {
    const onValueChange = renderSortable();
    act(() => {
      captured.props!.onDragEnd!(dragEnd('a', 'b', keyboardActivator('Space')));
    });
    expect(onValueChange).toHaveBeenCalledTimes(1);
    expect(onValueChange).toHaveBeenCalledWith(['b', 'a', 'c']);
  });

  it('commits a keyboard drop started with Enter', () => {
    const onValueChange = renderSortable();
    act(() => {
      captured.props!.onDragEnd!(dragEnd('c', 'a', keyboardActivator('Enter')));
    });
    expect(onValueChange).toHaveBeenCalledWith(['c', 'a', 'b']);
  });

  it('commits a pointer drop', () => {
    const onValueChange = renderSortable();
    act(() => {
      captured.props!.onDragEnd!(dragEnd('a', 'c', pointerActivator()));
    });
    expect(onValueChange).toHaveBeenCalledWith(['b', 'c', 'a']);
  });

  it('makes no change when dropped on itself or outside any item', () => {
    const onValueChange = renderSortable();
    act(() => {
      captured.props!.onDragEnd!(dragEnd('a', 'a', keyboardActivator('Space')));
      captured.props!.onDragEnd!(dragEnd('a', null, keyboardActivator('Space')));
    });
    expect(onValueChange).not.toHaveBeenCalled();
  });

  it('makes no change on cancel (Escape)', () => {
    const onValueChange = renderSortable();
    act(() => {
      captured.props!.onDragCancel!(dragEnd('a', 'b', keyboardActivator('Space')));
    });
    expect(onValueChange).not.toHaveBeenCalled();
  });
});
