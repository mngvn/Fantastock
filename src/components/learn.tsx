'use client';

import { useState } from 'react';
import { BADGES } from '@/game/learn/badges';
import { LESSONS, type Lesson } from '@/game/learn/lessons';
import { api } from '@/lib/api';
import type { Progress } from '@/server/db/schema';
import { ErrorNote, useAction } from './ui';

function Tick() {
  return (
    <svg width="26" height="26" viewBox="0 0 26 26" aria-hidden className="shrink-0">
      <path d="M0 0h26v26H0z" fill="var(--color-up)" />
      <path d="M6 13.5l4.5 4.5L20 8.5" fill="none" stroke="#fff" strokeWidth="3.5" />
    </svg>
  );
}

function LessonCard({
  lesson,
  done,
  onDone,
}: {
  lesson: Lesson;
  done: boolean;
  onDone: (progress: Progress) => void;
}) {
  const [picked, setPicked] = useState<number | null>(done ? lesson.answer : null);
  const { busy, error, run } = useAction();
  const right = picked === lesson.answer;
  return (
    <details className="group">
      <summary className="flex list-none items-center gap-4 py-4 [&::-webkit-details-marker]:hidden">
        <span className="min-w-0 flex-1">
          <span className="block font-display text-3xl leading-none font-extrabold group-hover:text-brand">
            {lesson.title}
          </span>
          <span className="mt-1 block text-dim">{lesson.summary}</span>
        </span>
        {done && (
          <>
            <Tick />
            <span className="sr-only">Finished</span>
          </>
        )}
        <svg
          width="14"
          height="14"
          viewBox="0 0 10 10"
          aria-hidden
          className="shrink-0 transition-transform group-open:rotate-180"
        >
          <path d="M5 9L0 1h10z" fill="currentColor" />
        </svg>
      </summary>
      <div className="max-w-prose space-y-3 pb-7 text-[1.05rem] leading-relaxed">
        {lesson.body.map((p) => (
          <p key={p}>{p}</p>
        ))}
        <fieldset className="bg-wash p-4" disabled={busy || done}>
          <legend className="sr-only">Question</legend>
          <p className="mb-3 font-bold">{lesson.question}</p>
          <div className="grid gap-2">
            {lesson.options.map((option, i) => (
              <button
                key={option}
                type="button"
                aria-pressed={picked === i}
                className="choice"
                onClick={() => {
                  setPicked(i);
                  if (i === lesson.answer)
                    void run(async () =>
                      onDone(await api<Progress>('lessons', 'POST', { id: lesson.id, answer: i })),
                    );
                }}
              >
                {option}
              </button>
            ))}
          </div>
          <div role="status">
            {picked !== null && (
              <p className="mt-3">
                <b>{right ? 'Right.' : 'Not quite. Have another look.'}</b> {right && lesson.why}
              </p>
            )}
          </div>
          <ErrorNote>{error}</ErrorNote>
        </fieldset>
      </div>
    </details>
  );
}

export function Learn({ initial }: { initial: Progress }) {
  const [progress, setProgress] = useState(initial);
  const earned = BADGES.filter((b) => b.id in progress.badges).length;
  return (
    <div className="grid items-start gap-x-14 gap-y-10 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <section>
        <h2 className="text-4xl">
          Lessons{' '}
          <span className="text-dim">
            {progress.lessons.length} of {LESSONS.length}
          </span>
        </h2>
        <div className="rows mt-2">
          {LESSONS.map((l) => (
            <LessonCard
              key={l.id}
              lesson={l}
              done={progress.lessons.includes(l.id)}
              onDone={setProgress}
            />
          ))}
        </div>
      </section>
      <section>
        <h2 className="text-4xl">
          Badges{' '}
          <span className="text-dim">
            {earned} of {BADGES.length}
          </span>
        </h2>
        <ul className="mt-4 space-y-2">
          {BADGES.map((b) => {
            const got = b.id in progress.badges;
            return (
              <li
                key={b.id}
                className={`flex items-center gap-4 px-4 py-3 ${got ? 'bg-deep text-white' : 'bg-wash'}`}
              >
                <svg width="30" height="34" viewBox="0 0 30 34" aria-hidden className="shrink-0">
                  <path d="M3 0h9l4 13H8zM27 0h-9l-4 13h8z" fill={got ? '#fff' : '#b9c0ce'} />
                  <circle cx="15" cy="22" r="11" fill={got ? '#ffd60a' : '#d5d9e2'} />
                  <path
                    d="M15 15.5l2 4.2 4.5.6-3.3 3.2.8 4.5-4-2.2-4 2.2.8-4.5-3.3-3.2 4.5-.6z"
                    fill={got ? '#11206e' : '#fff'}
                  />
                </svg>
                <div>
                  <p className="font-display text-2xl leading-none font-extrabold">
                    {b.name}
                    <span className="sr-only">{got ? ', earned' : ', not earned yet'}</span>
                  </p>
                  <p className={got ? 'text-white/85' : 'text-dim'}>{b.how}</p>
                </div>
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}
