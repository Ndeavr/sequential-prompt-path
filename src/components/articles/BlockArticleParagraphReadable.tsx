/**
 * UNPRO — BlockArticleParagraphReadable
 * Renders article HTML with scoped readable styles (.unpro-article in index.css).
 * Tables are wrapped in a local, keyboard-focusable horizontal scroll region.
 */

import { useLayoutEffect, useRef } from "react";
import "./articlePrices.css";

interface Props {
  html: string;
  className?: string;
}

function wrapTables(html: string): string {
  return html
    .replace(/<table\b/gi, '<div class="unpro-table-wrap" role="region" aria-label="Tableau" tabindex="0"><table')
    .replace(/<\/table>/gi, "</table></div>");
}

export default function BlockArticleParagraphReadable({ html, className = "" }: Props) {
  const article = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    article.current?.querySelectorAll<HTMLTableElement>(".unpro-table-wrap > table").forEach(table => {
      if (!table.textContent?.includes("$") || table.tHead?.rows.length !== 1) return;
      const headers = Array.from(table.tHead.rows[0].cells, cell => cell.textContent?.trim() || "");
      const rows = Array.from(table.tBodies).flatMap(body => Array.from(body.rows));
      // Leave complex tables in their keyboard-scrollable region.
      if (!headers.length || headers.some(h => !h) || rows.some(row =>
        row.cells.length !== headers.length || Array.from(row.cells).some(cell =>
          cell.tagName !== "TD" || cell.colSpan !== 1 || cell.rowSpan !== 1))) return;
      rows.forEach(row => Array.from(row.cells).forEach((cell, index) => {
        cell.dataset.columnLabel = headers[index];
      }));
      table.dataset.priceCards = "";
    });
  }, [html]);
  return (
    <div
      ref={article}
      className={`unpro-article ${className}`}
      dangerouslySetInnerHTML={{ __html: wrapTables(html) }}
    />
  );
}
