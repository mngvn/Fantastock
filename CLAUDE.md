# Fantastock

Fantasy leagues for the stock market: Next.js 16 (App Router), React 19, strict TypeScript,
Tailwind 4, Drizzle on Postgres, Supabase for sign-in and realtime. Read `docs/ARCHITECTURE.md`
first.

## Commands

```bash
npm run dev         # needs no setup; embedded database in .data/
npm run check       # format, lint, types, unit tests: run before every commit
npm run test:e2e    # builds, then plays a season on desktop and phone
npm run db:generate # after editing src/server/db/schema.ts
```

## Rules

- `src/game` is pure. No imports from the app, server or framework, no `Math.random`, no
  `Date.now`. Pass in an `Rng`, a time and a `Market`. ESLint enforces this.
- Game rules go in `src/game` with a test. Components only draw state and send commands.
- New player actions are a new entry in `commandSchema` and a case in `applyCommand`.
- Things that happen by themselves go in `advance`, and `nextDue` must say when.
- Live leagues never use made-up prices. If a price is missing, wait or show the last known one.
- Practice money is whole cents and holdings are thousandths of a share. No floating-point money.
- Stored leagues must keep loading: give new state fields a `.default()`.
- `toView` decides what other players may see. Queues, open claims and unlocked lineups are private.
- `src/server/alpaca.ts` is the only file that talks to the price provider.
- Errors meant for players are `RuleError` or `AppError`, in plain language that says what to do.
- Every screen must work at phone width and with a keyboard. Scroll containers need `relative`, or
  screen-reader labels inside them widen the page.
- Do not create pull requests unless asked.
