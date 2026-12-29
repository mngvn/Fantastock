import { percent } from '@/lib/format';

/** A change, told by its sign and arrow as well as its colour. */
export function Change({
  value,
  digits = 2,
  className = '',
}: {
  value: number | null | undefined;
  digits?: number;
  className?: string;
}) {
  if (value === null || value === undefined) return <span className="text-dim">–</span>;
  const tone = value > 0 ? 'text-up' : value < 0 ? 'text-down' : 'text-dim';
  return (
    <span className={`num whitespace-nowrap ${tone} ${className}`}>
      {value !== 0 && (
        <svg width="9" height="9" viewBox="0 0 10 10" aria-hidden className="mr-1 inline-block">
          <path d={value > 0 ? 'M5 1l5 8H0z' : 'M5 9L0 1h10z'} fill="currentColor" />
        </svg>
      )}
      {percent(value, digits)}
    </span>
  );
}
