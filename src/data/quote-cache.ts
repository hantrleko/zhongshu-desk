import { isIntraday, type Timeframe } from './resample.ts';
import { mapSymbol, type PublicQuote } from './quote.ts';

const PREFIX = 'zhongshu-desk:quote:';
/** Daily history is a few hundred bars per entry; this keeps the store well under the browser quota. */
export const CACHE_MAX_ENTRIES = 16;

export type QuoteStore = Pick<Storage, 'getItem' | 'setItem' | 'removeItem' | 'key' | 'length'>;

export interface CachedQuote {
  savedAt: number;
  quote: PublicQuote;
}

/** How long a saved quote is used without asking the network again. */
export function cacheMaxAge(timeframe: Timeframe): number {
  return isIntraday(timeframe) ? 60_000 : 10 * 60_000;
}

function keyOf(symbol: string, timeframe: Timeframe): string {
  return `${PREFIX}${mapSymbol(symbol).display}:${timeframe}`;
}

function cacheKeys(store: QuoteStore): string[] {
  const keys: string[] = [];
  for (let i = 0; i < store.length; i += 1) {
    const key = store.key(i);
    if (key?.startsWith(PREFIX)) keys.push(key);
  }
  return keys;
}

function parse(raw: string | null): CachedQuote | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as CachedQuote;
    if (typeof value.savedAt !== 'number' || !Array.isArray(value.quote?.bars) || value.quote.bars.length === 0) return null;
    return value;
  } catch {
    return null;
  }
}

export function readCachedQuote(store: QuoteStore, symbol: string, timeframe: Timeframe): CachedQuote | null {
  try {
    const cached = parse(store.getItem(keyOf(symbol, timeframe)));
    return cached && cached.quote.timeframe === timeframe ? cached : null;
  } catch {
    return null;
  }
}

/** Save a quote, dropping the oldest entries beyond the cap. A full or blocked store is ignored. */
export function writeCachedQuote(store: QuoteStore, quote: PublicQuote, now: number): void {
  try {
    const key = keyOf(quote.display, quote.timeframe);
    const others = cacheKeys(store)
      .filter((item) => item !== key)
      .map((item) => ({ key: item, savedAt: parse(store.getItem(item))?.savedAt ?? 0 }))
      .sort((a, b) => b.savedAt - a.savedAt);
    for (const stale of others.slice(CACHE_MAX_ENTRIES - 1)) store.removeItem(stale.key);
    store.setItem(key, JSON.stringify({ savedAt: now, quote } satisfies CachedQuote));
  } catch {
    // Quota or private mode: the quote is simply not cached.
  }
}

export interface LoadedQuote {
  quote: PublicQuote;
  /** Set when the quote came from the local store instead of the network. */
  cachedAt?: number;
  /** The network failed and an older saved quote was used. */
  stale?: boolean;
}

export interface CacheLoadOptions {
  store: QuoteStore | null;
  load: (symbol: string, timeframe: Timeframe) => Promise<PublicQuote>;
  now?: () => number;
  /** Quotes failing this are neither saved nor read back, so a bad series never sticks. */
  valid?: (quote: PublicQuote) => boolean;
  /** Skip a fresh cache entry and ask the network; used by refresh. */
  force?: boolean;
}

/**
 * A saved quote younger than `cacheMaxAge` is returned as is. Otherwise the network is asked and
 * the answer saved. When the network fails, an older saved quote is returned marked stale so the
 * page can say so; with nothing saved the error is passed on.
 */
export async function loadQuoteCached(symbol: string, timeframe: Timeframe, options: CacheLoadOptions): Promise<LoadedQuote> {
  const now = options.now ?? Date.now;
  const valid = options.valid ?? (() => true);
  const saved = options.store ? readCachedQuote(options.store, symbol, timeframe) : null;
  const cached = saved && valid(saved.quote) ? saved : null;
  if (cached && !options.force && now() - cached.savedAt < cacheMaxAge(timeframe)) {
    return { quote: cached.quote, cachedAt: cached.savedAt };
  }
  try {
    const quote = await options.load(symbol, timeframe);
    if (options.store && valid(quote)) writeCachedQuote(options.store, quote, now());
    return { quote };
  } catch (error) {
    if (cached) return { quote: cached.quote, cachedAt: cached.savedAt, stale: true };
    throw error;
  }
}
