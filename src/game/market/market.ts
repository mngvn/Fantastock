import { z } from 'zod';

/** One day of trading. All prices are dollars. */
export const barSchema = z.object({
  o: z.number().positive(),
  h: z.number().positive(),
  l: z.number().positive(),
  c: z.number().positive(),
});
export type Bar = z.infer<typeof barSchema>;

export interface Quote {
  price: number;
  previousClose: number;
  /** When this price was true. Never pretend an old price is current. */
  at: number;
}

export interface Split {
  id: number;
  symbol: string;
  /** New shares for each old one. */
  ratio: number;
}

/**
 * Where the rules get prices from. The sandbox computes them; live games load them from the
 * database first. Null always means "not known", and the rules wait rather than guess.
 */
export interface Market {
  now: number;
  quote(symbol: string): Quote | null;
  /** A finished or running day. */
  bar(symbol: string, date: string): Bar | null;
  /** Stock splits, oldest first. Bars are already adjusted for them; share counts are not. */
  splits?: Split[];
}

export const percentChange = (from: number, to: number): number => ((to - from) / from) * 100;

export const dayChange = (quote: Quote): number => percentChange(quote.previousClose, quote.price);
