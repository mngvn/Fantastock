import Link from 'next/link';
import { EnterForm, JoinForm } from '@/components/enter-form';
import { Footer, Header } from '@/components/header';
import { Poster } from '@/components/poster';
import { Crest } from '@/components/team';
import { ordinal, roundName } from '@/lib/format';
import { kitOf } from '@/lib/kits';
import { getUser } from '@/server/auth';
import { listLeagues, type LeagueSummary } from '@/server/leagues';

const RULES = [
  ['Draft', 'Take turns picking real stocks. Once one is gone, it is gone.'],
  ['Line up', 'Start five each week, name a captain for double points, and bet against one.'],
  [
    'Win the week',
    'One percent is one point. Outscore your rival from Monday’s open to Friday’s close.',
  ],
  [
    'Lift the trophy',
    'Trade, work the waivers, reach the playoffs, and hold it over your friends.',
  ],
] as const;

function status(l: LeagueSummary): string {
  if (l.phase === 'lobby')
    return `Waiting to draft, ${l.teams} ${l.teams === 1 ? 'team' : 'teams'}`;
  if (l.phase === 'draft') return 'Draft in progress';
  if (l.phase === 'finished') return `Season ${l.season} is over`;
  const round = roundName(l.round!, l.weeks, l.playoffTeams);
  return l.place ? `${round}, ${ordinal(l.place)} place, ${l.record}` : round;
}

export default async function HomePage() {
  const user = await getUser();
  if (!user)
    return (
      <>
        <Header user={null} />
        <main>
          <div className="on-colour bg-brand text-white">
            <div className="mx-auto grid max-w-6xl items-stretch lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
              <div className="flex flex-col justify-center px-4 py-10 sm:px-6 lg:py-16 lg:pr-12">
                <h1 className="text-6xl sm:text-8xl">
                  Fantasy football, but it’s the stock market
                </h1>
                <p className="mt-5 mb-8 max-w-[40ch] text-xl">
                  Draft stocks with your friends. Set a lineup. Win the week. No real money, ever.
                </p>
                <EnterForm action="Start playing" />
              </div>
              <Poster />
            </div>
          </div>
          <div className="page pt-14">
            <h2 className="mb-6 text-5xl">How a season goes</h2>
            <ol className="grid gap-x-10 gap-y-7 sm:grid-cols-2">
              {RULES.map(([title, text]) => (
                <li key={title} className="border-t-4 border-ink pt-3">
                  <h3 className="text-4xl">{title}</h3>
                  <p className="mt-1.5 max-w-[46ch] text-lg">{text}</p>
                </li>
              ))}
            </ol>
          </div>
        </main>
        <Footer />
      </>
    );

  const leagues = await listLeagues(user.id);
  return (
    <>
      <Header user={user} />
      <main>
        <div className="on-colour bg-brand text-white">
          <div className="page flex flex-wrap items-end justify-between gap-x-10 gap-y-6 py-9">
            <div>
              <h1 className="text-6xl sm:text-7xl">
                {leagues.length > 0 ? 'Your leagues' : `Welcome, ${user.name}`}
              </h1>
              <Link href="/league/new" className="btn btn-flash mt-5 px-7 py-3 text-xl">
                Start a league
              </Link>
            </div>
            <JoinForm />
          </div>
        </div>
        <div className="page space-y-12 pt-8">
          {leagues.length > 0 ? (
            <ul className="space-y-2">
              {leagues.map((l) => {
                const kit = kitOf(l.team.kit);
                return (
                  <li key={l.id}>
                    <Link
                      href={`/league/${l.id}`}
                      className="group flex items-center gap-4 px-4 py-4 sm:px-6"
                      style={{
                        color: kit.text,
                        background: `linear-gradient(112deg, ${kit.shirt} 92%, ${kit.trim} 92%)`,
                      }}
                    >
                      <Crest team={l.team} size={56} />
                      <span className="min-w-0 flex-1 pr-6">
                        <span className="block font-display text-3xl sm:text-4xl leading-none font-extrabold underline-offset-4 group-hover:underline">
                          {l.name}
                        </span>
                        <span className="mt-1 block">
                          {l.team.name} · {status(l)}
                        </span>
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="max-w-prose text-xl">
              Start a league and send your friends the code. On your own? Computer teams fill the
              empty seats.
            </p>
          )}
          <div className="grid gap-x-10 gap-y-7 sm:grid-cols-2">
            <Link href="/practice" className="group border-t-4 border-ink pt-3">
              <h2 className="text-4xl group-hover:text-brand">Practice portfolio</h2>
              <p className="mt-1.5 max-w-[46ch] text-lg">
                Trade $100,000 of pretend cash and see whether you can beat the S&P 500.
              </p>
            </Link>
            <Link href="/learn" className="group border-t-4 border-ink pt-3">
              <h2 className="text-4xl group-hover:text-brand">Know the game</h2>
              <p className="mt-1.5 max-w-[46ch] text-lg">
                Ten short lessons, from what a share is to when to go short. Earn badges.
              </p>
            </Link>
          </div>
        </div>
      </main>
      <Footer />
    </>
  );
}
