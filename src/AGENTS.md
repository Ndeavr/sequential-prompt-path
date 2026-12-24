# src

- Mobile docks (`[data-bottom-dock]`) share `useDockAutoHide` + `src/styles/dock-glass.css`; the page atmosphere lives only in `StableBackgroundLayer` + `src/styles/atmosphere.css`. Why: one scroll listener and one animated layer, no per-dock or per-page copies.
