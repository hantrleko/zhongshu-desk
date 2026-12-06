import { describe, expect, it, vi } from 'vitest';
import type { PublicQuote } from '../src/data/quote.ts';
import {
  CACHE_MAX_ENTRIES, cacheMaxAge, loadQuoteCached, readCachedQuote, writeCachedQuote, type QuoteStore,
} from '../src/data/quote-cache.ts';

function memoryStore(): QuoteStore & { map: Map<string, string> } {
  const map = new Map<string, string>();
  return {
    map,
    get length() { return map.size; },
    key: (index: number) => [...map.keys()][index] ?? null,
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => { map.set(key, value); },
    removeItem: (key: string) => { map.delete(key); },
  };
}

function quote(display: string, close = 10, timeframe: PublicQuote['timeframe'] = 'D'): PublicQuote {
  return {
    symbol: display, display, market: 'us', source: 'yahoo', timeframe,
    bars: [{ time: 1, open: close, high: close, low: close, close }], last: close,
  };
}

describe('quote cache', () => {
  it('uses a fresh entry without asking the network', async () => {
    const store = memoryStore();
    writeCachedQuote(store, quote('AAPL', 11), 1_000);
    const load = vi.fn();
    const got = await loadQuoteCached('AAPL', 'D', { store, load, now: () => 1_000 + cacheMaxAge('D') - 1 });
    expect(load).not.toHaveBeenCalled();
    expect(got).toEqual({ quote: quote('AAPL', 11), cachedAt: 1_000 });
  });

  it('asks the network once the entry is too old, and saves the answer', async () => {
    const store = memoryStore();
    writeCachedQuote(store, quote('AAPL', 11), 1_000);
    const later = 1_000 + cacheMaxAge('D');
    const got = await loadQuoteCached('AAPL', 'D', { store, load: async () => quote('AAPL', 12), now: () => later });
    expect(got).toEqual({ quote: quote('AAPL', 12) });
    expect(readCachedQuote(store, 'AAPL', 'D')).toEqual({ savedAt: later, quote: quote('AAPL', 12) });
  });

  it('keeps intraday entries for a shorter time and separates timeframes', () => {
    expect(cacheMaxAge('5m')).toBeLessThan(cacheMaxAge('D'));
    const store = memoryStore();
    writeCachedQuote(store, quote('AAPL', 11, 'D'), 1);
    expect(readCachedQuote(store, 'AAPL', 'W')).toBeNull();
  });

  it('skips a fresh entry when forced', async () => {
    const store = memoryStore();
    writeCachedQuote(store, quote('AAPL', 11), 1_000);
    const got = await loadQuoteCached('AAPL', 'D', { store, load: async () => quote('AAPL', 13), now: () => 1_001, force: true });
    expect(got.quote.last).toBe(13);
    expect(got.cachedAt).toBeUndefined();
  });

  it('falls back to an old entry marked stale when the network fails, and rethrows with none', async () => {
    const store = memoryStore();
    writeCachedQuote(store, quote('AAPL', 11), 1_000);
    const fail = async (): Promise<PublicQuote> => { throw new Error('down'); };
    const got = await loadQuoteCached('AAPL', 'D', { store, load: fail, now: () => 9_999_999 });
    expect(got).toEqual({ quote: quote('AAPL', 11), cachedAt: 1_000, stale: true });
    await expect(loadQuoteCached('MSFT', 'D', { store, load: fail })).rejects.toThrow('down');
    await expect(loadQuoteCached('AAPL', 'D', { store: null, load: fail })).rejects.toThrow('down');
  });

  it('drops the oldest entries beyond the cap and ignores corrupt ones', () => {
    const store = memoryStore();
    for (let i = 0; i < CACHE_MAX_ENTRIES + 3; i += 1) writeCachedQuote(store, quote(`S${i}`), i + 1);
    expect(store.map.size).toBe(CACHE_MAX_ENTRIES);
    expect(readCachedQuote(store, 'S0', 'D')).toBeNull();
    expect(readCachedQuote(store, `S${CACHE_MAX_ENTRIES + 2}`, 'D')).not.toBeNull();
    store.map.set('zhongshu-desk:quote:BAD:D', '{oops');
    expect(readCachedQuote(store, 'BAD', 'D')).toBeNull();
  });

  it('neither saves nor reads back a quote that fails validation', async () => {
    const store = memoryStore();
    const valid = (item: PublicQuote): boolean => (item.last ?? 0) > 0;
    await loadQuoteCached('AAPL', 'D', { store, load: async () => quote('AAPL', -1), valid, now: () => 1 });
    expect(store.map.size).toBe(0);
    writeCachedQuote(store, quote('AAPL', -1), 1);
    const got = await loadQuoteCached('AAPL', 'D', { store, load: async () => quote('AAPL', 15), valid, now: () => 2 });
    expect(got).toEqual({ quote: quote('AAPL', 15) });
  });

  it('survives a store that refuses writes', async () => {
    const store = memoryStore();
    store.setItem = () => { throw new Error('quota'); };
    const got = await loadQuoteCached('AAPL', 'D', { store, load: async () => quote('AAPL', 14) });
    expect(got.quote.last).toBe(14);
  });
});
