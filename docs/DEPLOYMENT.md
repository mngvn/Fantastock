# Put it online

About 30 minutes. All the services have free plans that suit a group of friends.

## 1. Supabase

1. Create a project at <https://supabase.com>.
2. **Authentication > Sign In / Providers**: turn on **Allow anonymous sign-ins** and **Allow manual
   linking**. Turn on Google and Discord too if you want them; each asks for a client ID and secret.
3. **Realtime > Settings**: keep **Allow public access** on. Only version numbers are sent.

## 2. Database tables

From **Connect** in Supabase, copy the **Session pooler** connection string and run, on your
computer:

```bash
DATABASE_URL="postgresql://..." npm run db:migrate
```

Run this again after any update that adds a file to `drizzle/`.

## 3. Live prices (optional)

Create a free account at <https://alpaca.markets> and generate API keys for market data. The free
plan's current prices come from one exchange (IEX), and final scores use the whole market. Check that its terms fit your use: they are written for personal,
non-commercial use, so do not charge people to play on it. Without keys the site offers the sandbox
market only.

## 4. Notifications (optional)

Run `npx web-push generate-vapid-keys` for the two VAPID keys. `VAPID_SUBJECT` is an address push
services can use to reach you, such as `mailto:you@example.com`.

## 5. Vercel

Import the repository at <https://vercel.com/new> and add these environment variables:

| Name                                                     | Where it comes from                                           |
| -------------------------------------------------------- | ------------------------------------------------------------- |
| `DATABASE_URL`                                           | Supabase > Connect > **Transaction pooler**                   |
| `NEXT_PUBLIC_SUPABASE_URL`                               | Supabase > Project Settings > API                             |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`                   | Supabase > Project Settings > API keys                        |
| `SUPABASE_SECRET_KEY`                                    | Supabase > Project Settings > API keys. Keep this one secret. |
| `CRON_SECRET`                                            | Run `openssl rand -hex 32`                                    |
| `ALPACA_KEY_ID`, `ALPACA_SECRET_KEY`                     | Step 3                                                        |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` | Step 4                                                        |

Vercel reads the schedule from `vercel.json` by itself: after the opening bell and after the close,
Monday to Friday.

## 6. Point Supabase at the site

**Authentication > URL Configuration**: set **Site URL** to your Vercel address and add
`https://YOUR-SITE/auth/callback` to **Redirect URLs**.

## 7. Check it

Open `https://YOUR-SITE/api/health`. It answers `{"ok":true}` when the site can reach the database.
Then start a sandbox league and join it from a second device. With price keys, opening **Practice**
once loads a year of history, after which live leagues are offered.

## Going back

In Vercel, open **Deployments**, choose the last good one and select **Instant Rollback**.
