import { describe, expect, it } from 'vitest';
import { analyze } from '../src/engine/analyze.ts';
import { markStats, walkForwardMarks, type MarkEvent } from '../src/engine/stats.ts';
import type { Bar } from '../src/engine/types.ts';
import bars300308 from './fixtures/bars-300308-daily.json';

const bars: Bar[] = bars300308.bars;

function flat(closes: number[]): Bar[] {
  return closes.map((close, index) => ({ time: index + 1, open: close, high: close, low: close, close }));
}

describe('walk-forward marks', () => {
  const events = walkForwardMarks(bars, 'bi');

  it('never sees a mark before the bar it sits on', () => {
    expect(events.length).toBeGreaterThan(0);
    for (const event of events) {
      expect(bars[event.seenIndex].time).toBeGreaterThanOrEqual(event.markTime);
      expect(event.seenPrice).toBe(bars[event.seenIndex].close);
    }
  });

  it('flags as kept exactly the marks of the full analysis', () => {
    const full = new Set(analyze(bars).biMarks.map((mark) => `${mark.kind}@${mark.time}`));
    const kept = events.filter((event) => event.kept).map((event) => `${event.kind}@${event.markTime}`);
    expect(new Set(kept)).toEqual(full);
  });

  it('gives the same events whether or not later bars exist', () => {
    const cut = 300;
    const early = walkForwardMarks(bars.slice(0, cut), 'bi').map(({ kind, markTime, seenIndex }) => ({ kind, markTime, seenIndex }));
    const again = events.filter((event) => event.seenIndex < cut).map(({ kind, markTime, seenIndex }) => ({ kind, markTime, seenIndex }));
    expect(early).toEqual(again);
  });
});

describe('mark statistics', () => {
  const series = flat([10, 11, 12, 9, 8, 10, 12]);
  const event = (kind: MarkEvent['kind'], seenIndex: number): MarkEvent =>
    ({ kind, markTime: seenIndex + 1, markPrice: 1, seenIndex, seenPrice: series[seenIndex].close, kept: true });

  it('measures from the close where the mark appeared, in the mark direction', () => {
    const [buy] = markStats([event('buy1', 0), event('buy1', 2)], series, [2]);
    // 10 -> 12 is +20%, 12 -> 8 is -33.3%
    expect(buy.count).toBe(2);
    expect(buy.horizons[0].samples).toBe(2);
    expect(buy.horizons[0].winRate).toBe(0.5);
    expect(buy.horizons[0].mean).toBeCloseTo((0.2 - 1 / 3) / 2, 10);
    const [sell] = markStats([event('sell1', 2)], series, [2]);
    expect(sell.horizons[0].mean).toBeCloseTo(1 / 3, 10);
    expect(sell.horizons[0].winRate).toBe(1);
  });

  it('leaves out events without enough bars after them', () => {
    const [stat] = markStats([event('buy3', 5)], series, [1, 5]);
    expect(stat.horizons[0].samples).toBe(1);
    expect(stat.horizons[1]).toEqual({ horizon: 5, samples: 0, winRate: null, mean: null, median: null });
  });

  it('takes the middle value as median and skips kinds with no events', () => {
    const stats = markStats([event('buy2', 0), event('buy2', 1), event('buy2', 2)], series, [1]);
    expect(stats).toHaveLength(1);
    // moves: +10%, +9.09%, -25%
    expect(stats[0].horizons[0].median).toBeCloseTo(12 / 11 - 1, 10);
  });
});
