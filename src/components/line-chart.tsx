'use client';

import { useEffect, useId, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { marketDate } from '@/lib/format';

export interface Series {
  name: string;
  color: string;
  values: number[];
}

const HEIGHT = 240;
const TOP = 12;
const BOTTOM = 26;
const RIGHT = 62;

/** About four round numbers across a range. */
function ticks(min: number, max: number): number[] {
  const rough = (max - min) / 3 || Math.abs(max) / 4 || 1;
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 2.5, 5, 10].map((n) => n * power).find((s) => s >= rough)!;
  const out: number[] = [];
  for (let v = Math.ceil(min / step) * step; v <= max + step * 1e-6; v += step) out.push(v);
  return out;
}

/** Lines over market days, with a crosshair for mouse, touch and arrow keys, and a table. */
export function LineChart({
  label,
  dates,
  series,
  format,
  axis = format,
}: {
  label: string;
  dates: string[];
  series: Series[];
  format: (value: number) => string;
  axis?: (value: number) => string;
}) {
  // State, not a ref: the measured element changes when the first data arrives.
  const [box, setBox] = useState<HTMLDivElement | null>(null);
  const [width, setWidth] = useState(640);
  const [at, setAt] = useState<number | null>(null);
  const wash = useId();
  useEffect(() => {
    if (!box) return;
    const observer = new ResizeObserver(([entry]) => setWidth(entry!.contentRect.width));
    observer.observe(box);
    return () => observer.disconnect();
  }, [box]);

  if (dates.length < 2)
    return (
      <div ref={setBox} className="grid h-40 place-items-center bg-wash px-4 text-center text-dim">
        The chart starts after two market days.
      </div>
    );

  const all = series.flatMap((s) => s.values);
  const [low, high] = [Math.min(...all), Math.max(...all)];
  const pad = (high - low) * 0.08 || Math.abs(high) * 0.02 || 1;
  const [min, max] = [low - pad, high + pad];
  const plot = Math.max(40, width - RIGHT);
  const x = (i: number) => (i / (dates.length - 1)) * plot;
  const y = (v: number) => TOP + (1 - (v - min) / (max - min)) * (HEIGHT - TOP - BOTTOM);
  const path = (values: number[]) =>
    values.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join('');
  const last = dates.length - 1;
  const marks = [0, Math.round(last / 2), last];
  const main = series[0]!;

  const point = (e: PointerEvent) => {
    const { left } = e.currentTarget.getBoundingClientRect();
    setAt(Math.max(0, Math.min(last, Math.round(((e.clientX - left) / plot) * last))));
  };
  const keys = (e: KeyboardEvent) => {
    const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (e.key === 'Escape') setAt(null);
    if (!step) return;
    e.preventDefault();
    setAt(Math.max(0, Math.min(last, (at ?? last) + step)));
  };

  return (
    <figure>
      {series.length > 1 && (
        <figcaption className="mb-2 flex flex-wrap gap-x-5 gap-y-1">
          {series.map((s) => (
            <span key={s.name} className="flex items-center gap-2">
              <span aria-hidden className="h-1 w-5" style={{ background: s.color }} />
              {s.name}
            </span>
          ))}
        </figcaption>
      )}
      <div ref={setBox} className="relative">
        <svg
          width="100%"
          height={HEIGHT}
          role="img"
          aria-label={`${label}. Latest: ${series.map((s) => `${s.name} ${format(s.values.at(-1)!)}`).join(', ')}. Use the arrow keys to read each day.`}
          tabIndex={0}
          className="block touch-pan-y select-none"
          onPointerMove={point}
          onPointerDown={point}
          onPointerLeave={() => setAt(null)}
          onBlur={() => setAt(null)}
          onKeyDown={keys}
        >
          <defs>
            <linearGradient id={wash} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor={main.color} stopOpacity="0.14" />
              <stop offset="1" stopColor={main.color} stopOpacity="0.02" />
            </linearGradient>
          </defs>
          {ticks(min, max).map((v) => (
            <g key={v}>
              <line x1={0} x2={plot} y1={y(v)} y2={y(v)} stroke="var(--color-line)" />
              <text x={plot + 8} y={y(v) + 5} fontSize="14" fill="var(--color-dim)" className="num">
                {axis(v)}
              </text>
            </g>
          ))}
          {marks.map((i, n) => (
            <text
              key={i}
              x={x(i)}
              y={HEIGHT - 5}
              fontSize="14"
              fill="var(--color-dim)"
              textAnchor={(['start', 'middle', 'end'] as const)[n]}
            >
              {marketDate(dates[i]!)}
            </text>
          ))}
          {series.length === 1 && (
            <path
              d={`${path(main.values)}L${plot} ${HEIGHT - BOTTOM}L0 ${HEIGHT - BOTTOM}Z`}
              fill={`url(#${wash})`}
            />
          )}
          {[...series].reverse().map((s) => (
            <path
              key={s.name}
              d={path(s.values)}
              fill="none"
              stroke={s.color}
              strokeWidth="2"
              strokeLinejoin="round"
              strokeLinecap="round"
            />
          ))}
          {at !== null && (
            <line
              x1={x(at)}
              x2={x(at)}
              y1={TOP}
              y2={HEIGHT - BOTTOM}
              stroke="var(--color-ink)"
              strokeOpacity="0.5"
            />
          )}
          {[...series].reverse().map((s) => (
            <circle
              key={s.name}
              cx={x(at ?? last)}
              cy={y(s.values[at ?? last]!)}
              r="5"
              fill={s.color}
              stroke="#fff"
              strokeWidth="2"
            />
          ))}
        </svg>
        {at !== null && (
          <div
            role="status"
            className="pointer-events-none absolute top-0 bg-ink px-3 py-2 text-[0.94rem] whitespace-nowrap text-white"
            style={x(at) > plot / 2 ? { right: width - x(at) + 12 } : { left: x(at) + 12 }}
          >
            <div className="opacity-80">{marketDate(dates[at]!)}</div>
            {series.map((s) => (
              <div key={s.name} className="num font-bold">
                {series.length > 1 && <span className="mr-2 font-normal">{s.name}</span>}
                {format(s.values[at]!)}
              </div>
            ))}
          </div>
        )}
      </div>
      <details className="mt-2">
        <summary className="inline-block py-1 text-[0.94rem] text-dim underline underline-offset-4">
          Show as a table
        </summary>
        <div className="mt-2 max-h-60 relative overflow-auto">
          <table className="num w-full text-left text-[0.94rem]">
            <thead>
              <tr>
                <th className="py-1 pr-4">Day</th>
                {series.map((s) => (
                  <th key={s.name} className="py-1 pr-4">
                    {s.name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {dates
                .map((d, i) => (
                  <tr key={d}>
                    <td className="py-0.5 pr-4">{marketDate(d)}</td>
                    {series.map((s) => (
                      <td key={s.name} className="py-0.5 pr-4">
                        {format(s.values[i]!)}
                      </td>
                    ))}
                  </tr>
                ))
                .reverse()}
            </tbody>
          </table>
        </div>
      </details>
    </figure>
  );
}
