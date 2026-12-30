import { useRef, type RefObject } from "react";

/**
 * For a dialog opened from code instead of by its own trigger: Radix then has
 * nowhere to send the keyboard when it closes. Spread the result on the
 * dialog's content, and it goes back to where it was, or to `fallback` if that
 * is gone. Anything that took the focus meanwhile keeps it.
 */
export function useReturnFocus(fallback?: RefObject<HTMLElement | null>) {
  const from = useRef<Element | null>(null);
  return {
    onOpenAutoFocus: () => {
      from.current = document.activeElement;
    },
    onCloseAutoFocus: (e: Event) => {
      e.preventDefault();
      if (document.activeElement && document.activeElement !== document.body) return;
      const was = from.current;
      const usable = was instanceof HTMLElement || was instanceof SVGElement;
      if (usable && was !== document.body && was.isConnected) was.focus();
      else fallback?.current?.focus();
    },
  };
}
