// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import type { ReactNode } from "react";
import { CONNECT_COPY, WIDGET_IDS } from "@/features/connect/widgetRegistry";
import PageWidgetCatalog from "./PageWidgetCatalog";

vi.mock("@/layouts/MainLayout", () => ({ default: ({ children }: { children: ReactNode }) => <>{children}</> }));
vi.mock("@/seo/components/SeoHead", () => ({ default: () => null }));

afterEach(cleanup);

describe("calculator catalog", () => {
  const catalog = (path: string, lang: "fr" | "en") => render(<MemoryRouter initialEntries={[path]}><PageWidgetCatalog lang={lang} /></MemoryRouter>);
  it("lists every calculator with search and audience filter in both languages", () => {
    catalog("/widgets", "fr");
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(CONNECT_COPY.fr.catalog.h1);
    const list = screen.getByTestId("widget-list");
    expect(within(list).getAllByRole("listitem").length).toBe(WIDGET_IDS.length);
    expect(within(list).getAllByRole("button", { name: "Ajouter à votre site Web" }).length).toBe(WIDGET_IDS.length);
    fireEvent.click(screen.getByRole("button", { name: "Entrepreneurs" }));
    expect(within(list).getAllByRole("listitem").length).toBe(3);
    fireEvent.click(screen.getByRole("button", { name: "Tous" }));
    fireEvent.change(screen.getByLabelText("Chercher un calculateur"), { target: { value: "TAXES" } });
    expect(within(list).getAllByRole("listitem").length).toBe(1);
    fireEvent.change(screen.getByLabelText("Chercher un calculateur"), { target: { value: "zzz" } });
    expect(screen.getByRole("status").textContent).toBe(CONNECT_COPY.fr.catalog.empty);
    cleanup();
    catalog("/en/widgets?public=homeowner", "en");
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(CONNECT_COPY.en.catalog.h1);
    expect(within(screen.getByTestId("widget-list")).getAllByRole("listitem").length).toBe(4);
    expect(screen.getAllByRole("button", { name: "Add to your website" }).length).toBe(4);
  });
});
