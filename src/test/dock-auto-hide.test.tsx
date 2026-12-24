import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { render, cleanup } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { DOCK_AWAY_ATTR, isMainScroller, stepDock, useDockAutoHide } from "@/hooks/useDockAutoHide";

const read = (p: string) => readFileSync(p, "utf8");
const away = () => document.documentElement.hasAttribute(DOCK_AWAY_ATTR);

function Dock({ path }: { path: string }) {
  useDockAutoHide(path);
  return <nav data-bottom-dock="nav" />;
}
function sized(el: HTMLElement, clientHeight: number, scrollHeight: number, clientWidth = 390) {
  Object.defineProperties(el, {
    clientHeight: { configurable: true, value: clientHeight },
    scrollHeight: { configurable: true, value: scrollHeight },
    clientWidth: { configurable: true, value: clientWidth },
  });
}
function scrollPage(y: number) {
  Object.defineProperty(window, "scrollY", { configurable: true, value: y });
  document.dispatchEvent(new Event("scroll"));
}
function scrollEl(el: HTMLElement, top: number) {
  el.scrollTop = top;
  el.dispatchEvent(new Event("scroll"));
}

describe("shared mobile dock visibility", () => {
  beforeEach(() => {
    Object.defineProperty(window, "innerHeight", { configurable: true, value: 844 });
    Object.defineProperty(window, "innerWidth", { configurable: true, value: 390 });
    Object.defineProperty(window, "scrollY", { configurable: true, value: 0 });
    sized(document.documentElement, 844, 4000);
  });
  afterEach(() => {
    cleanup();
    document.documentElement.removeAttribute("data-keyboard-open");
    document.body.innerHTML = "";
  });

  it("hides after 14 px down, restores after 5 px up and at the top", () => {
    let s = stepDock({ travel: 0, away: false }, 100, 10);
    expect(s.away).toBe(false);
    s = stepDock(s, 104, 4);
    expect(s.away).toBe(true);
    s = stepDock(s, 100, -4);
    expect(s.away).toBe(true);
    s = stepDock(s, 99, -1);
    expect(s.away).toBe(false);
    expect(stepDock({ travel: 200, away: true }, 8, 0).away).toBe(false);
  });

  it("publishes one state for every dock and removes it with the last one", () => {
    const a = render(<Dock path="/a" />);
    const b = render(<Dock path="/a" />);
    scrollPage(300);
    scrollPage(340);
    expect(away()).toBe(true);
    a.unmount();
    expect(away()).toBe(true);
    scrollPage(330);
    expect(away()).toBe(false);
    scrollPage(400);
    expect(away()).toBe(true);
    b.unmount();
    expect(away()).toBe(false);
  });

  it("restores on navigation", () => {
    const view = render(<Dock path="/a" />);
    scrollPage(300);
    scrollPage(360);
    expect(away()).toBe(true);
    view.rerender(<Dock path="/b" />);
    expect(away()).toBe(false);
  });

  it("follows the main nested scroller, never menus, dialogs or small lists", () => {
    render(<Dock path="/a" />);
    const main = document.createElement("main");
    const menu = document.createElement("div");
    menu.setAttribute("role", "menu");
    const dialog = document.createElement("div");
    dialog.setAttribute("role", "dialog");
    const inner = document.createElement("div");
    dialog.append(inner);
    const list = document.createElement("div");
    document.body.append(main, menu, dialog, list);
    sized(main, 760, 3000); sized(menu, 760, 3000); sized(inner, 760, 3000); sized(list, 240, 3000);
    expect(isMainScroller(main)).toBe(true);
    for (const el of [menu, inner, list]) {
      expect(isMainScroller(el)).toBe(false);
      scrollEl(el, 100); scrollEl(el, 400);
      expect(away()).toBe(false);
    }
    scrollEl(main, 100); scrollEl(main, 160);
    expect(away()).toBe(true);
    scrollEl(main, 150);
    expect(away()).toBe(false);
    scrollEl(main, 300);
    expect(away()).toBe(true);
    scrollEl(main, 0);
    expect(away()).toBe(false);
  });

  it("ignores scrolling caused by the open keyboard", () => {
    render(<Dock path="/a" />);
    document.documentElement.setAttribute("data-keyboard-open", "true");
    scrollPage(200); scrollPage(500);
    expect(away()).toBe(false);
  });

  it("keeps the style contract: no hit targets, focus, keyboard, previews, reduced motion", () => {
    const css = read("src/styles/dock-glass.css");
    expect(css).toContain("html[data-dock-away] [data-bottom-dock]:not(:has(:focus-visible)) *");
    expect(css).toContain("pointer-events: none !important");
    expect(css).toContain('html[data-keyboard-open="true"] [data-bottom-dock]');
    expect(css).toContain("body:has([data-work-photo-preview], [data-photo-lightbox]) :is([data-bottom-dock], [data-clara-dock])");
    expect(css).toContain("visibility: hidden");
    expect(css).toMatch(/prefers-reduced-motion: reduce\) \{\s*\[data-bottom-dock\]/);
    for (const file of ["src/components/home-unicorn/BottomDockGlass.tsx", "src/components/navigation/MobileBottomNav.tsx"]) {
      const src = read(file);
      expect(src).toContain("useDockAutoHide(pathname)");
      expect(src).toContain("unpro-dock-glass");
      expect(src).toContain("unpro-dock-clara");
      expect(src).not.toContain("addEventListener");
    }
    expect(read("src/components/navigation/MobileBottomNav.tsx")).toContain('document.querySelector(\'[data-bottom-dock="glass"]\')');
  });

  it("drifts the shared background with transforms only and stays still on reduced motion", () => {
    const css = read("src/styles/atmosphere.css");
    const layer = read("src/components/system/background/StableBackgroundLayer.tsx");
    expect(layer).toContain("data-atmos-layer");
    expect(layer).toContain('<div className="atmos-aurora"><i /><i /><i /></div>');
    const frames = css.split("@keyframes").slice(1).map(block => block.split("@media")[0]);
    expect(frames).toHaveLength(3);
    for (const block of frames) expect(block.replace(/transform:[^;]+;/g, "")).not.toMatch(/[a-z-]+:\s*[^;{}]+;/);
    expect(css).toMatch(/prefers-reduced-motion: reduce\) \{\s*\.atmos-aurora i \{ animation: none !important/);
    expect(css).not.toMatch(/filter:\s*blur/);
  });

  it("carries the themed page shells on the same single layer", () => {
    const css = read("src/styles/atmosphere.css");
    for (const scope of [".home-light", ".landing-warm", ".growth-page", ".audit-gold", ".admin-theme"]) {
      expect(css).toMatch(new RegExp(`html:has\\([^{]*\\${scope}[^{]*\\[data-atmos-layer\\]|\\[data-atmos-layer\\]\\) [^{]*\\${scope}`));
    }
    expect(css.match(/animation:\s*atmos-drift/g)).toHaveLength(3);
    expect(css).toContain("--atmos-base: #f7f6f0");
    expect(css).not.toMatch(/\.(home-light|landing-warm|growth-page|audit-gold)[^{]*\{[^}]*animation/);
  });
});
