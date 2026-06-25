# CLAUDE.md

Guidance for AI assistants working in the **Fantastock** repository.

## What this is

Fantastock is a **client-only browser game** for playing the stock market with no
real money. It has two modes:

- **Classic Trading** (`/classic`) — start with cash, buy/sell real companies at
  live prices, track portfolio P/L and trade history.
- **Fantasy Draft** (`/fantasy`) — 2–8 players on one device snake-draft stocks
  into rosters; live standings rank players by portfolio % return.

There is **no backend**. Everything runs in the browser. Game state lives in
`localStorage`. Market data comes from the Finnhub API when a key is configured,
otherwise from a deterministic built-in simulated market so the app always works
offline.

## Tech stack

- **React 18** + **TypeScript** (strict mode)
- **Vite 5** (dev server + build)
- **React Router 6** using **`HashRouter`** (required for GitHub Pages deep
  links — do not switch to `BrowserRouter`)
- No state-management library, no CSS framework, no test runner

## Commands

```bash
npm install        # install dependencies
npm run dev        # dev server at http://localhost:5173
npm run build      # type-check (tsc --noEmit) then vite build → dist/
npm run preview    # preview the production build
npm run typecheck  # tsc --noEmit only
```

There is **no linter and no test suite**. The type checker is the only automated
gate — always run `npm run typecheck` (or `npm run build`) before committing.
TypeScript is strict with `noUnusedLocals` and `noUnusedParameters`, so unused
variables/imports will fail the build.

## Project structure

```
src/
  main.tsx              app entry; wraps <App> in HashRouter + StrictMode
  App.tsx               route table (Home, /classic, /fantasy, catch-all → /)
  types.ts              ALL shared domain types live here
  index.css            global styles (single stylesheet; uses class names)
  components/
    Header.tsx          top nav + live/simulated data pill
    Modal.tsx           reusable dialog
  data/
    stocks.ts           the tradable universe (STOCKS) + STOCK_BY_SYMBOL, SECTORS
  hooks/
    useQuotes.ts        loads quotes for symbols; manual + optional auto refresh
  services/
    marketData.ts       getQuotes/getQuote: Finnhub + simulated fallback + cache
    storage.ts          useLocalStorage hook (persist + cross-tab sync)
  modes/
    classic/
      classicLogic.ts   pure functions: buy/sell/summarize/holdingRows
      ClassicMode.tsx   classic mode UI
      TradeDialog.tsx   buy/sell dialog
    fantasy/
      fantasyLogic.ts   pure functions: draft order, draftStock, standings, etc.
      FantasyMode.tsx   orchestrates setup → drafting → standings via game.status
      FantasySetup.tsx  player/roster setup
      FantasyDraft.tsx  draft board
      FantasyStandings.tsx  league standings
  pages/
    Home.tsx            landing / mode picker
  utils/
    format.ts           formatMoney/Percent/Date, changeClass, uid
```

## Architecture & conventions

**Logic vs. UI separation.** Each mode keeps its game rules in a pure
`*Logic.ts` module (no React, no side effects) and its rendering in `.tsx`
components. Game-state transitions are **pure functions that take a game and
return a new game** (immutable updates with spreads). When adding game rules,
put them in the `*Logic.ts` file and keep components thin. This makes the logic
trivially testable even though there are currently no tests.

**Types are centralized.** All shared domain types live in `src/types.ts`
(`Stock`, `Quote`, `QuoteMap`, `Holding`, `Transaction`, `ClassicGame`,
`DraftPick`, `FantasyPlayer`, `FantasyGame`, etc.). Add new shared types there;
local helper types (e.g. `TradeResult`, `PortfolioSummary`, `PlayerStanding`)
live next to the logic that uses them. Use `import type { ... }` for type-only
imports.

**Persistence.** Use the `useLocalStorage<T>(key, initial)` hook from
`services/storage.ts` — it returns `[value, setValue, clear]`, mirrors writes
across tabs, and swallows quota/serialization errors. Storage keys are namespaced
`fantastock.*`:
- `fantastock.classic` → `ClassicGame | null`
- `fantastock.fantasy` → `FantasyGame | null`

A `null` value means "no game yet" and drives the mode's setup screen.

**Market data.** Always fetch quotes through `useQuotes(symbols, autoRefreshMs?)`
or `getQuotes`/`getQuote` in `services/marketData.ts`. Never call Finnhub
directly from components. Key behaviors to preserve:
- The API key comes from `import.meta.env.VITE_FINNHUB_API_KEY` (Vite env var,
  must be prefixed `VITE_`).
- Any failure (no key, network error, unknown symbol returning zeros) falls back
  to a **simulated quote** so the UI never breaks. Don't introduce code paths
  that can throw all the way to the component.
- The simulated market is **deterministic** (sine waves seeded from the symbol +
  current time in days), so prices drift believably and "check back later" shows
  movement. Quotes are cached for 30s to respect the free-tier rate limit.
- `usingRealData` (boolean) reflects whether a key is configured; the Header pill
  uses it to show "● Live data" vs "● Simulated".

**The stock universe** is a hardcoded curated list in `src/data/stocks.ts`.
`basePrice` only seeds the simulated market. To add a stock, append to `STOCKS`
with `symbol`/`name`/`sector`/`basePrice`; `STOCK_BY_SYMBOL` and `SECTORS` are
derived automatically.

**Formatting.** Use helpers in `utils/format.ts` (`formatMoney`,
`formatSignedMoney`, `formatPercent`, `formatDate`, `changeClass`) rather than
inlining `toLocaleString`. Use `uid()` for client-side ids.

**Styling.** A single global `src/index.css` with semantic class names (e.g.
`pos`/`neg`/`flat` from `changeClass`). No CSS modules or styled-components —
match the existing class-name approach.

## Build & deploy notes

- `vite.config.ts` sets `base: './'` (relative asset paths) so the build works
  under any path, including a GitHub Pages project subpath. Combined with
  `HashRouter`, deep links don't 404. **Keep both.**
- `.github/workflows/deploy.yml` builds and deploys to GitHub Pages on push to
  `main` (or manual `workflow_dispatch`). It injects the optional
  `VITE_FINNHUB_API_KEY` repository secret at build time.
- For local live data: `cp .env.example .env` and set `VITE_FINNHUB_API_KEY`,
  then restart the dev server. `.env` is gitignored — never commit keys.

## Working agreements

- Run `npm run typecheck` before committing; fix unused-var/param errors.
- Keep mode rules in `*Logic.ts` as pure, immutable functions; keep components
  presentational.
- Preserve the simulated-market fallback — the game must run with no API key.
- This is a game "for entertainment only, not investment advice"; keep that
  framing in user-facing copy.
- Do not create pull requests unless explicitly asked.
