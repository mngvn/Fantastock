import type { Stock } from '../types';

// A curated universe of well-known, liquid US stocks. `basePrice` is a rough
// reference price used only to seed the simulated-market fallback; when a real
// Finnhub API key is configured these prices come from the live API instead.
export const STOCKS: Stock[] = [
  { symbol: 'AAPL', name: 'Apple Inc.', sector: 'Technology', basePrice: 195 },
  { symbol: 'MSFT', name: 'Microsoft Corp.', sector: 'Technology', basePrice: 420 },
  { symbol: 'GOOGL', name: 'Alphabet Inc.', sector: 'Technology', basePrice: 175 },
  { symbol: 'AMZN', name: 'Amazon.com Inc.', sector: 'Consumer Discretionary', basePrice: 185 },
  { symbol: 'NVDA', name: 'NVIDIA Corp.', sector: 'Technology', basePrice: 120 },
  { symbol: 'META', name: 'Meta Platforms Inc.', sector: 'Technology', basePrice: 500 },
  { symbol: 'TSLA', name: 'Tesla Inc.', sector: 'Consumer Discretionary', basePrice: 250 },
  { symbol: 'BRK.B', name: 'Berkshire Hathaway', sector: 'Financials', basePrice: 440 },
  { symbol: 'JPM', name: 'JPMorgan Chase & Co.', sector: 'Financials', basePrice: 205 },
  { symbol: 'V', name: 'Visa Inc.', sector: 'Financials', basePrice: 275 },
  { symbol: 'MA', name: 'Mastercard Inc.', sector: 'Financials', basePrice: 460 },
  { symbol: 'JNJ', name: 'Johnson & Johnson', sector: 'Healthcare', basePrice: 150 },
  { symbol: 'UNH', name: 'UnitedHealth Group', sector: 'Healthcare', basePrice: 490 },
  { symbol: 'LLY', name: 'Eli Lilly & Co.', sector: 'Healthcare', basePrice: 880 },
  { symbol: 'PFE', name: 'Pfizer Inc.', sector: 'Healthcare', basePrice: 28 },
  { symbol: 'XOM', name: 'Exxon Mobil Corp.', sector: 'Energy', basePrice: 115 },
  { symbol: 'CVX', name: 'Chevron Corp.', sector: 'Energy', basePrice: 155 },
  { symbol: 'WMT', name: 'Walmart Inc.', sector: 'Consumer Staples', basePrice: 67 },
  { symbol: 'COST', name: 'Costco Wholesale', sector: 'Consumer Staples', basePrice: 850 },
  { symbol: 'PG', name: 'Procter & Gamble', sector: 'Consumer Staples', basePrice: 165 },
  { symbol: 'KO', name: 'Coca-Cola Co.', sector: 'Consumer Staples', basePrice: 62 },
  { symbol: 'PEP', name: 'PepsiCo Inc.', sector: 'Consumer Staples', basePrice: 170 },
  { symbol: 'HD', name: 'Home Depot Inc.', sector: 'Consumer Discretionary', basePrice: 345 },
  { symbol: 'MCD', name: "McDonald's Corp.", sector: 'Consumer Discretionary', basePrice: 260 },
  { symbol: 'NKE', name: 'Nike Inc.', sector: 'Consumer Discretionary', basePrice: 95 },
  { symbol: 'DIS', name: 'Walt Disney Co.', sector: 'Communication Services', basePrice: 100 },
  { symbol: 'NFLX', name: 'Netflix Inc.', sector: 'Communication Services', basePrice: 640 },
  { symbol: 'INTC', name: 'Intel Corp.', sector: 'Technology', basePrice: 31 },
  { symbol: 'AMD', name: 'Advanced Micro Devices', sector: 'Technology', basePrice: 160 },
  { symbol: 'CRM', name: 'Salesforce Inc.', sector: 'Technology', basePrice: 255 },
  { symbol: 'ADBE', name: 'Adobe Inc.', sector: 'Technology', basePrice: 525 },
  { symbol: 'BA', name: 'Boeing Co.', sector: 'Industrials', basePrice: 180 },
  { symbol: 'CAT', name: 'Caterpillar Inc.', sector: 'Industrials', basePrice: 335 },
  { symbol: 'GE', name: 'General Electric', sector: 'Industrials', basePrice: 165 },
  { symbol: 'BAC', name: 'Bank of America', sector: 'Financials', basePrice: 40 },
  { symbol: 'T', name: 'AT&T Inc.', sector: 'Communication Services', basePrice: 19 },
  { symbol: 'VZ', name: 'Verizon Communications', sector: 'Communication Services', basePrice: 40 },
  { symbol: 'ORCL', name: 'Oracle Corp.', sector: 'Technology', basePrice: 140 },
  { symbol: 'QCOM', name: 'Qualcomm Inc.', sector: 'Technology', basePrice: 170 },
  { symbol: 'SBUX', name: 'Starbucks Corp.', sector: 'Consumer Discretionary', basePrice: 80 },
];

export const STOCK_BY_SYMBOL: Record<string, Stock> = Object.fromEntries(
  STOCKS.map((s) => [s.symbol, s]),
);

export const SECTORS: string[] = Array.from(new Set(STOCKS.map((s) => s.sector))).sort();
