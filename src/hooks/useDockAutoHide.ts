/**
 * UNPRO — shared mobile dock visibility (BottomDockGlass, MobileBottomNav,
 * AdminBottomNav and any `[data-bottom-dock]`).
 *
 * One listener set for the whole app, however many docks mount. It publishes
 * `data-dock-away` on <html>; `src/styles/dock-glass.css` does the rest
 * (keyboard and photo previews are pure CSS, from `data-keyboard-open` and
 * the preview markers, so they hide and restore immediately).
 *
 * Scrolling down hides, a small upward movement or the top restores. Nested
 * page scrollers count; menus, dialogs, lists and side panels never do.
 */
import { useEffect } from "react";
import "@/styles/dock-glass.css";

export const DOCK_AWAY_ATTR = "data-dock-away";
const HIDE_AFTER = 14;
const SHOW_AFTER = -5;
const TOP = 8;
const UNRELATED = [
  '[role="dialog"]', '[role="menu"]', '[role="listbox"]', '[role="tablist"]',
  "[data-radix-popper-content-wrapper]", "[data-bottom-dock]", "[data-clara-dock]",
  "[data-work-photo-preview]", "[data-photo-lightbox]", "header", "nav", "aside",
  "textarea", "input", "select", "pre", "table",
].join(",");

export interface DockState { travel: number; away: boolean }

/** Pure step: accumulated travel in one direction decides the state. */
export function stepDock(state: DockState, y: number, delta: number): DockState {
  const travel = delta === 0 ? state.travel
    : Math.sign(delta) === Math.sign(state.travel) ? state.travel + delta : delta;
  let away = state.away;
  if (y <= TOP || travel <= SHOW_AFTER) away = false;
  else if (travel >= HIDE_AFTER) away = true;
  return { travel, away };
}

/** A nested element only drives the dock when it is the page's main scroller. */
export function isMainScroller(el: Element): boolean {
  if (el.closest(UNRELATED)) return false;
  if (el.scrollHeight - el.clientHeight < 1) return false;
  return el.clientHeight >= window.innerHeight * 0.55 && el.clientWidth >= window.innerWidth * 0.6;
}

let users = 0;
let state: DockState = { travel: 0, away: false };
let positions = new WeakMap<object, number>();
let detach: (() => void) | null = null;

function publish() {
  const root = document.documentElement;
  if (state.away) root.setAttribute(DOCK_AWAY_ATTR, "");
  else root.removeAttribute(DOCK_AWAY_ATTR);
}

export function resetDock() {
  state = { travel: 0, away: false };
  positions = new WeakMap();
  if (typeof document !== "undefined") {
    positions.set(document, Math.max(0, window.scrollY));
    publish();
  }
}

function onScroll(event: Event) {
  const root = document.documentElement;
  // Keyboard scroll adjustments are not reading gestures.
  if (root.hasAttribute("data-keyboard-open")) { state = { ...state, travel: 0 }; return; }
  const target = event.target;
  let key: object;
  let y: number;
  if (target === document || target === root || target === document.body) {
    const page = document.scrollingElement || root;
    key = document;
    y = Math.max(0, Math.min(window.scrollY, page.scrollHeight - page.clientHeight));
  } else if (target instanceof Element && isMainScroller(target)) {
    key = target;
    y = Math.max(0, Math.min(target.scrollTop, target.scrollHeight - target.clientHeight));
  } else return;
  const last = positions.get(key);
  positions.set(key, y);
  if (last === undefined && y > TOP) return;
  const next = stepDock(state, y, y - (last ?? y));
  const changed = next.away !== state.away;
  state = next;
  if (changed) publish();
}

/** Call from every dock; `resetKey` (the pathname) restores it on navigation. */
export function useDockAutoHide(resetKey?: string) {
  useEffect(() => {
    users += 1;
    if (users === 1) {
      resetDock();
      document.addEventListener("scroll", onScroll, { capture: true, passive: true });
      detach = () => document.removeEventListener("scroll", onScroll, true);
    }
    return () => {
      users -= 1;
      if (users === 0) {
        detach?.();
        detach = null;
        state = { travel: 0, away: false };
        document.documentElement.removeAttribute(DOCK_AWAY_ATTR);
      }
    };
  }, []);
  useEffect(() => { resetDock(); }, [resetKey]);
}
