import { describe, expect, it } from 'vitest';
import { resampleWeekly } from '../src/data/resample.ts';
import { analyze } from '../src/engine/analyze.ts';
import { higherBands, higherCopy, higherTimeframe } from '../src/ui/higher-level.ts';
import bars300308 from './fixtures/bars-300308-daily.json';

describe('higher-level overlay', () => {
  it('maps each timeframe to the level drawn above it', () => {
    expect(higherTimeframe('5m')).toBe('30m');
    expect(higherTimeframe('15m')).toBe('1h');
    expect(higherTimeframe('30m')).toBe('D');
    expect(higherTimeframe('1h')).toBe('D');
    expect(higherTimeframe('D')).toBe('W');
    expect(higherTimeframe('W')).toBeNull();
  });

  it('places weekly stroke hubs on daily bar times with the weekly band', () => {
    const daily = bars300308.bars;
    const weekly = resampleWeekly(daily);
    const hubs = analyze(weekly).biHubs;
    expect(hubs.length).toBeGreaterThan(0);
    const bands = higherBands(weekly, daily);
    expect(bands).toHaveLength(hubs.length);
    const times = new Set(daily.map((bar) => bar.time));
    bands.forEach((band, index) => {
      expect(times.has(band.startTime)).toBe(true);
      expect(times.has(band.endTime)).toBe(true);
      expect(band.high).toBe(hubs[index].zg);
      expect(band.low).toBe(hubs[index].zd);
      expect(band.startTime).toBeGreaterThanOrEqual(hubs[index].startTime);
      // The last weekly bar of the hub covers its whole week.
      expect(band.endTime).toBeGreaterThanOrEqual(hubs[index].endTime);
      expect(band.endTime).toBeLessThan(hubs[index].endTime + 7 * 86_400);
    });
  });

  it('drops hubs outside the shown bars and clips a partial one', () => {
    const daily = bars300308.bars;
    const weekly = resampleWeekly(daily);
    const all = higherBands(weekly, daily);
    const last = all[all.length - 1];
    const tail = daily.filter((bar) => bar.time > last.startTime);
    const clipped = higherBands(weekly, tail);
    expect(clipped).toHaveLength(1);
    expect(clipped[0].startTime).toBe(tail[0].time);
    expect(clipped[0].endTime).toBe(last.endTime);
    expect(higherBands(weekly, [])).toEqual([]);
    expect(higherBands([], daily)).toEqual([]);
  });

  it('returns nothing instead of throwing on an invalid higher series', () => {
    const bad = [{ time: 2, open: 1, high: 1, low: 1, close: 1 }, { time: 1, open: 1, high: 1, low: 1, close: 1 }];
    expect(higherBands(bad, bars300308.bars)).toEqual([]);
  });

  it('names the overlaid level in both languages', () => {
    expect(higherCopy('zh', 'W').frame).toBe('周线中枢');
    expect(higherCopy('en', 'D').frame).toBe('Daily hub');
    expect(higherCopy('zh', null).tip).toContain('没有更大的级别');
  });
});
