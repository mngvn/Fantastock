# Fantastock

Fantasy football, but it's the stock market. Draft real stocks with your friends, set a lineup
every week, and play head-to-head until somebody lifts the trophy. Pretend money only.

## What you can do

- **Run a league.** Four to twelve teams, joined with a link, with no sign-up. Computer teams fill
  empty seats.
- **Draft live.** A snake draft with a clock, a queue, and automatic picks for anyone who is away.
- **Play each week.** Start five stocks, name a captain for double points, and bet against one.
  One percent is one point. Then playoffs, a champion and a trophy cabinet.
- **Work the league.** Trades, free agents, waivers, chat with reactions, and a written recap of
  every week.
- **Choose the market.** Live leagues follow real prices. Sandbox leagues use made-up prices and
  news, so a whole season fits in one evening.
- **Practise.** A $100,000 pretend portfolio with market, limit and stop orders, charted against the
  S&P 500, plus ten short lessons and badges.

## Run it on your computer

You need Node 22 or newer. Nothing else: no accounts, no database, no keys.

```bash
npm install
npm run dev      # http://localhost:3000
```

Data is kept in `.data/`. Without price keys you get the sandbox market. To try live prices, copy
`.env.example` to `.env.local` and fill in the two Alpaca lines.

## Put it online

See [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) for Vercel and Supabase, step by step.

## Work on it

```bash
npm run check      # formatting, lint, types, unit tests
npm run test:e2e   # plays a season in a real browser, desktop and phone
```

[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) explains how it fits together.

Fantastock is a game. Nothing in it is investment advice, and it is not connected to any broker.
