import { DEFAULT_ENGINE_OPTIONS } from '../src/engine/options.ts';
import { describe, expect, it, vi } from 'vitest';
import { synthesize } from '../src/data/synthesize.ts';
import { fetchPublicQuote } from '../src/data/quote.ts';
import { analyze } from '../src/engine/analyze.ts';
import { buildBi, canFormBi } from '../src/engine/bi.ts';
import { biMinDistance, resolveEngineOptions } from '../src/engine/options.ts';
import type { Bi, MergedBar } from '../src/engine/types.ts';
import bars300308 from './fixtures/bars-300308-daily.json';
import tencentDay from './fixtures/tencent-sh600519-day20.json';
import { fractal, merged } from './helpers.ts';

function spanExtreme(bars: readonly MergedBar[], stroke: Bi, pick: 'high' | 'low'): number {
  let value = pick === 'high' ? -Infinity : Infinity;
  for (let i = stroke.startIndex; i <= stroke.endIndex; i += 1) {
    value = pick === 'high' ? Math.max(value, bars[i].high) : Math.min(value, bars[i].low);
  }
  return value;
}

describe('engine options', () => {
  it('resolves unknown input to the published defaults', () => {
    expect(resolveEngineOptions()).toEqual(DEFAULT_ENGINE_OPTIONS);
    expect(Object.values(DEFAULT_ENGINE_OPTIONS).filter((value) => value === true)).toEqual([]);
    expect(resolveEngineOptions({ biMode: 'new', biStrictEnd: true, forceMetric: 'bogus' as never })).toEqual({
      ...DEFAULT_ENGINE_OPTIONS,
      biMode: 'new',
      biStrictEnd: true,
    });
    expect(biMinDistance('old')).toBe(4);
    expect(biMinDistance('new')).toBe(3);
  });

  it('new-style strokes accept a center distance of 3 with three raw bars between the centers', () => {
    const bars = [merged(0, 12, 10), merged(1, 11, 9), merged(2, 13, 11), merged(3, 15, 13), merged(4, 17, 15), merged(5, 16, 14)];
    // Fold two extra raw bars into the middle so three raw bars sit strictly between the centers.
    bars[2] = { ...bars[2], startIndex: 2, endIndex: 3 };
    bars[3] = { ...bars[3], startIndex: 4, endIndex: 5 };
    bars[4] = { ...bars[4], startIndex: 6, endIndex: 6 };
    const bottom = fractal('bottom', 1, 11, 9);
    const top = fractal('top', 4, 17, 15);
    expect(canFormBi(bottom, top, bars)).toBe(false);
    expect(canFormBi(bottom, top, bars, resolveEngineOptions({ biMode: 'new' }))).toBe(true);
    bars[2] = { ...bars[2], startIndex: 2, endIndex: 2 };
    bars[3] = { ...bars[3], startIndex: 3, endIndex: 3 };
    bars[4] = { ...bars[4], startIndex: 4, endIndex: 4 };
    expect(canFormBi(bottom, top, bars, resolveEngineOptions({ biMode: 'new' }))).toBe(false);
    expect(buildBi([bottom, top], bars, resolveEngineOptions({ biMode: 'new' }))).toHaveLength(0);
  });

  it('strict ends make every stroke end the extreme of its own span on real bars', () => {
    const relaxed = analyze(bars300308.bars);
    const strict = analyze(bars300308.bars, { biStrictEnd: true });
    const breaksRule = (result: typeof relaxed): number =>
      result.bi.filter((stroke) => {
        const pick = stroke.direction === 'up' ? 'high' : 'low';
        return stroke.endPrice !== spanExtreme(result.merged, stroke, pick);
      }).length;
    expect(breaksRule(relaxed)).toBeGreaterThan(0);
    expect(breaksRule(strict)).toBe(0);
    expect(strict.bi.length).toBeGreaterThan(0);
  });

  it('segment overlap rule refuses three strokes that share no price range', () => {
    const bars = synthesize([32, 100, 16, 24]);
    expect(analyze(bars).segments).toHaveLength(1);
    expect(analyze(bars, { segmentRequireOverlap: true }).segments).toHaveLength(0);
  });

  it('keeps the lesson segments when their first three strokes overlap', () => {
    const bars = synthesize([100, 140, 110, 150, 120, 160, 130]);
    const loose = analyze(bars);
    const strict = analyze(bars, { segmentRequireOverlap: true });
    expect(strict.segments).toEqual(loose.segments);
  });
});

describe('quote timeout', () => {
  it('falls through to the next source when a body never arrives', async () => {
    vi.useFakeTimers();
    try {
      let calls = 0;
      const fetchImpl = vi.fn(async () => {
        calls += 1;
        if (calls === 1) {
          return { ok: true, status: 200, text: () => new Promise<string>(() => undefined) } as unknown as Response;
        }
        return new Response(JSON.stringify(tencentDay), { status: 200 });
      });
      const pending = fetchPublicQuote('600519', 'D', fetchImpl as unknown as typeof fetch);
      await vi.advanceTimersByTimeAsync(8000);
      const quote = await pending;
      expect(quote.source).toBe('tencent');
      expect(calls).toBe(2);
    } finally {
      vi.useRealTimers();
    }
  });
});
