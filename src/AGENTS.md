# src

- Mobile docks (`[data-bottom-dock]`) share `useDockAutoHide` + `src/styles/dock-glass.css`; the page atmosphere lives only in `StableBackgroundLayer` + `src/styles/atmosphere.css`. Why: one scroll listener and one animated layer, no per-dock or per-page copies.
- Displayed text never wraps between a word or number and its closing punctuation, unit, currency or note mark, nor after an opening quotation mark: `installSiteTypography` (`src/lib/siteTypography.ts`) binds existing spaces at display time, sitewide; prerendered or SEO copy uses `\u00a0` at the source; never `break-all` on prose, never a blanket `nowrap`, never touch stored data or input values. Why: orphan punctuation on mobile, without overflow.
