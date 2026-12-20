import { describe, expect, it } from 'vitest';
import { parseCsvBars, parseCsvTime } from '../src/data/csv.ts';
import { resampleWeekly } from '../src/data/resample.ts';
import { analyze } from '../src/engine/analyze.ts';
import { findNested } from '../src/engine/nested.ts';
import { resolveEngineOptions } from '../src/engine/options.ts';
import { walkForwardMarks } from '../src/engine/stats.ts';
import type { Analysis, Bar, Mark } from '../src/engine/types.ts';
import { structureSummary } from '../src/ui/summary.ts';
import bars300308 from './fixtures/bars-300308-daily.json';

describe('local CSV import', () => {
  it('reads dates in the common layouts', () => {
    expect(parseCsvTime('2024-01-31')).toBe(Date.UTC(2024, 0, 31) / 1000);
    expect(parseCsvTime('2024/1/5 09:30')).toBe(Date.UTC(2024, 0, 5, 9, 30) / 1000);
    expect(parseCsvTime('20240131')).toBe(Date.UTC(2024, 0, 31) / 1000);
    expect(parseCsvTime('1706659200')).toBe(1706659200);
    expect(parseCsvTime('1706659200000')).toBe(1706659200);
    expect(parseCsvTime('open')).toBeNull();
  });

  it('maps English and Chinese headers in any column order, sorts, and drops bad rows', () => {
    const english = parseCsvBars('Date,Close,Open,High,Low,Volume\n2024-01-03,11,10,12,9,100\n2024-01-02,10,9,11,8,50\n2024-01-04,x,1,2,3,4\n');
    expect(english.skipped).toBe(1);
    expect(english.bars).toEqual([
      { time: Date.UTC(2024, 0, 2) / 1000, open: 9, high: 11, low: 8, close: 10, volume: 50 },
      { time: Date.UTC(2024, 0, 3) / 1000, open: 10, high: 12, low: 9, close: 11, volume: 100 },
    ]);
    const chinese = parseCsvBars('\uFEFF日期\t开盘\t最高\t最低\t收盘\r\n20240102\t9\t11\t8\t10\r\n');
    expect(chinese.bars).toEqual([{ time: Date.UTC(2024, 0, 2) / 1000, open: 9, high: 11, low: 8, close: 10 }]);
  });

  it('reads a headerless file, keeps the last row of a repeated time, and rejects an unknown header', () => {
    const plain = parseCsvBars('2024-01-02,9,11,8,10\n2024-01-02,9,12,8,11\n2024-01-03,5,4,6,5\n');
    expect(plain.bars).toHaveLength(1);
    expect(plain.bars[0].high).toBe(12);
    expect(plain.skipped).toBe(1);
    expect(parseCsvBars('foo,bar\n1,2\n')).toEqual({ bars: [], skipped: 1 });
    expect(parseCsvBars('')).toEqual({ bars: [], skipped: 0 });
  });

  it('round-trips a real series into the engine', () => {
    const bars = bars300308.bars as Bar[];
    const text = ['date,open,high,low,close', ...bars.map((bar) => `${new Date(bar.time * 1000).toISOString().slice(0, 10)},${bar.open},${bar.high},${bar.low},${bar.close}`)].join('\n');
    const read = parseCsvBars(text);
    expect(read.skipped).toBe(0);
    expect(analyze(read.bars).bi.length).toBe(analyze(bars.map(({ volume: _volume, ...bar }) => bar)).bi.length);
  });
});

describe('nested intervals', () => {
  const stroke = { id: 'bi-9', direction: 'down' as const, startIndex: 0, endIndex: 1, startTime: 100, endTime: 200, startPrice: 9, endPrice: 5, high: 9, low: 5 };
  const first = (kind: Mark['kind'], time: number): Mark => ({
    kind, time, price: 5, hubId: 'h', level: 'bi', pending: false,
    divergence: { basis: 'range', enterId: 'bi-7', leaveId: 'bi-9', enterArea: 2, leaveArea: 1, metric: 'area' },
  });
  const higher = { ...analyze([]), bi: [stroke], biMarks: [first('buy1', 200)] } as Analysis;
  const higherBars = [100, 150, 200, 250].map((time) => ({ time, open: 1, high: 1, low: 1, close: 1 }));

  it('confirms only with a same-side first-class point inside the leaving stroke', () => {
    expect(findNested(higherBars, higher, [first('buy1', 249)])[0].lower?.time).toBe(249);
    expect(findNested(higherBars, higher, [first('buy1p', 120), first('buy1', 230)])[0].lower?.time).toBe(230);
    expect(findNested(higherBars, higher, [first('buy1', 250)])[0].lower).toBeNull();
    expect(findNested(higherBars, higher, [first('sell1', 210)])[0].lower).toBeNull();
    expect(findNested(higherBars, higher, [{ ...first('buy1', 210), kind: 'buy2' }])[0].lower).toBeNull();
    expect(findNested(higherBars, higher, [])[0]).toMatchObject({ side: 'buy', from: 100, to: 250 });
  });

  it('runs on weekly against daily bars of a real series', () => {
    const daily = bars300308.bars as Bar[];
    const weekly = resampleWeekly(daily);
    const nested = findNested(weekly, analyze(weekly), analyze(daily).biMarks);
    for (const item of nested) {
      expect(item.to).toBeGreaterThan(item.from);
      if (item.lower) expect(item.lower.time).toBeGreaterThanOrEqual(item.from);
    }
  });
});

describe('vanished marks and the text summary', () => {
  const bars = (bars300308.bars as Bar[]).slice(0, 220);

  it('records the price of every walk-forward mark, kept or not', () => {
    const events = walkForwardMarks(bars, 'bi');
    expect(events.length).toBeGreaterThan(0);
    for (const event of events) expect(Number.isFinite(event.markPrice)).toBe(true);
    const final = new Set(analyze(bars).biMarks.map((mark) => `${mark.kind}@${mark.time}`));
    for (const event of events) expect(event.kept).toBe(final.has(`${event.kind}@${event.markTime}`));
  });

  it('writes the structure as text in both languages and names the rules in force', () => {
    const options = resolveEngineOptions({ quasiMarks: true, forceMetric: 'peak' });
    const input = { symbol: '300308', timeframe: 'D', level: 'bi' as const, bars, analysis: analyze(bars, options), options };
    const zh = structureSummary(input, 'zh');
    expect(zh).toContain('300308 · D · 笔中枢');
    expect(zh).toContain('类二 / 类三');
    expect(zh).toContain('柱峰值');
    expect(zh).toContain('不是买卖建议');
    const en = structureSummary(input, 'en');
    expect(en).toContain('stroke hubs');
    expect(en).toContain('not advice');
    expect(structureSummary({ ...input, bars: [], analysis: analyze([]) }, 'zh')).toContain('没有 K 线');
  });
});
