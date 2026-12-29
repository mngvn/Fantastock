# Architecture

```
browser ── command ──▶ API route ──▶ advance + applyCommand (pure rules) ──▶ Postgres
   ▲                                   ▲                                        │
   │                                   └── Market: live prices or sandbox       │
   └──────── "version 12 exists" ◀── Supabase Realtime (or polling) ◀───────────┘
```

## The parts

| Folder           | What it does                                                                       |
| ---------------- | ---------------------------------------------------------------------------------- |
| `src/game`       | The rules: market calendar, sandbox market, leagues, practice, lessons. Pure code. |
| `src/server`     | Database, sign-in, prices, saving, notifications. Never imported by a browser.     |
| `src/components` | The interface. It sends commands and draws what comes back.                        |
| `src/app`        | Pages and API routes. Thin.                                                        |

## Decisions worth knowing

**A league is one document.** The whole state is one JSON value with a version number. A command
loads it, computes the next state with a pure function, and saves only if the version has not moved.
If it has, it computes again. Two players acting at the same moment both succeed.

**Time passes when somebody looks.** Draft clocks, lineup locks and final scores need no timers.
`advance` brings a league up to the present: every read calls it, and it can replay a month in one
go. `nextDue` is stored in the `due_at` column so a scheduled job (twice each weekday, see
`vercel.json`) finishes weeks nobody opened and sends the results.

**One market interface, two markets.** Rules only see `Market`: a time, a quote and a daily bar. The
sandbox computes any price from a seed and a date, so nothing is stored. The live one is loaded from
our own tables before the rules run.

**Prices are fetched once for everyone.** The server reads all stocks together, at most once a
minute, and only if someone asks. Browsers never see the key or the provider. Daily bars are kept,
so scoring uses our own history. If the provider is down, the app shows the last price and its time.

**A week is scored from official bars.** Points are the percent change from the first day's open to
the last day's close. If a stock has no bar, final scoring waits, and after a limit counts it as
unchanged rather than blocking the league.

**Splits are applied once.** When stored prices and the provider disagree by a clean ratio, that is a
split. History is rewritten once, under a database lock, and each practice portfolio adjusts its
holdings the next time it is opened. Dividends are ignored.

**All randomness is seeded.** The state of the dice is stored with the league, so any result can be
replayed in a test. `Math.random` and `Date.now` are lint errors in `src/game`.

**Secrets between rivals stay secret.** `toView` builds what each player may see. Queues, waiver
claims, open trades of others and lineups that are not locked yet never reach another browser.

**The database is closed.** Row-level security is on for every table with no policies, so the public
Supabase key can read nothing. All access goes through the server.

## Known limits

- Market holidays are computed from the exchange's rules. A one-off closure, such as a day of
  mourning, is not known in advance.
- On the free plan, current prices come from one exchange (IEX), so they can differ slightly from the
  official price. Final scores use bars from the whole market.
- During a draft with Supabase, computer picks appear when a browser next checks, every two seconds.
