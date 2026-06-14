# 📈 Fantastock

**Fantasy Stock Market Trading** — a browser game for playing the market with
zero real money on the line. Two game modes, real market data, no account
required.

## Game modes

### 💼 Classic Trading
Start with a cash balance, then buy and sell from a universe of real, well-known
companies at live prices. Your portfolio, cash, cost basis, and profit/loss are
tracked automatically, and a full trade history is kept. Come back anytime and
hit **Refresh** to see how your positions are doing.

### 🏈 Fantasy Draft
Gather 2–8 players sharing one device and **snake-draft** stocks into your
rosters, fantasy-football style. Once the draft is complete, the league
standings rank every player by their portfolio's percentage return — and update
live (auto-refreshing) as the market moves. Highest return wins.

## Market data

Quotes come from the [Finnhub](https://finnhub.io) API when an API key is
configured. If no key is set — or a request fails — Fantastock automatically
falls back to a built-in **simulated market** whose prices still drift over
time, so the game is fully playable out of the box and offline. The header shows
whether you're on **● Live data** or **● Simulated**.

To use live data:

1. Create a free account at [finnhub.io](https://finnhub.io) and copy your API key.
2. `cp .env.example .env`
3. Paste your key into `VITE_FINNHUB_API_KEY` in `.env`.
4. Restart the dev server.

## Getting started

```bash
npm install        # install dependencies
npm run dev        # start the dev server at http://localhost:5173
npm run build      # type-check and build for production
npm run preview    # preview the production build
```

## Deploying to GitHub Pages

A GitHub Actions workflow (`.github/workflows/deploy.yml`) builds the app and
publishes it to GitHub Pages. To enable it:

1. In the repo, go to **Settings → Pages** and set **Source** to
   **GitHub Actions**.
2. Push to the `main` branch (or run the **Deploy to GitHub Pages** workflow
   manually from the **Actions** tab via *Run workflow*).
3. The site goes live at `https://<your-user>.github.io/<repo>/`.

The app uses a relative asset base and `HashRouter`, so it works under the
Pages project subpath with no extra configuration and deep links never 404.

**Optional — live data on the deployed site:** add a repository secret named
`VITE_FINNHUB_API_KEY` (**Settings → Secrets and variables → Actions**) with
your Finnhub key. Without it, the deployed site runs on the simulated market.

## Persistence

Games are saved to your browser's `localStorage`, so a classic portfolio or an
in-progress draft survives refreshes and closing the tab. Use the **Reset** /
**New league** buttons to start over.

## Tech stack

- React 18 + TypeScript
- Vite
- React Router
- No backend — everything runs client-side

## Project structure

```
src/
  components/        shared UI (Header, Modal)
  data/stocks.ts     the tradable stock universe
  hooks/useQuotes.ts quote-fetching hook with manual + auto refresh
  services/
    marketData.ts    live Finnhub quotes + simulated-market fallback
    storage.ts       localStorage-backed state hook
  modes/
    classic/         Classic Trading mode (logic + UI)
    fantasy/         Fantasy Draft mode (logic + UI)
  pages/Home.tsx     landing page / mode picker
  utils/format.ts    money / percent / date formatting helpers
```

> ⚠️ Fantastock is a game for entertainment only. It is **not** investment
> advice, and no real trades or money are involved.
