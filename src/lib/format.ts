/** Numbers and dates as people read them. A real minus sign, and always a sign on a change. */
const minus = (text: string): string => text.replace('-', '−');

const dollars = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const whole = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  maximumFractionDigits: 0,
});

export const price = (value: number): string => dollars.format(value);
export const money = (cents: number): string => minus(dollars.format(cents / 100));
export const roundMoney = (cents: number): string => minus(whole.format(cents / 100));
/** Rounded, without ever saying "minus zero". */
const fixed = (n: number, digits: number): string =>
  minus(n.toFixed(digits)).replace(/^−(0(?:\.0+)?)$/, '$1');
export const points = (n: number): string => fixed(n, 1);
export const percent = (n: number, digits = 2): string => `${n > 0 ? '+' : ''}${fixed(n, digits)}%`;
export const shares = (units: number): string =>
  (units / 1000).toLocaleString('en-US', { maximumFractionDigits: 3 });

export const ordinal = (n: number): string => {
  const tens = n % 100;
  const suffix = tens > 10 && tens < 14 ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th');
  return `${n}${suffix}`;
};

/** A market date such as 2026-03-09, without shifting it into another time zone. */
export const marketDate = (date: string, weekday = false): string =>
  new Date(`${date}T12:00:00Z`).toLocaleDateString('en-US', {
    timeZone: 'UTC',
    month: 'short',
    day: 'numeric',
    ...(weekday ? { weekday: 'long' } : {}),
  });

export const roundName = (round: number, weeks: number, playoffTeams: number): string => {
  if (round <= weeks) return `Week ${round}`;
  return playoffTeams === 4 && round === weeks + 1 ? 'Semifinals' : 'Final';
};
