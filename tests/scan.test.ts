import { describe, expect, it } from 'vitest';
import { analyze } from '../src/engine/analyze.ts';
import type { Bar } from '../src/engine/types.ts';
import { scanBars, scanLine, scanSymbols, type ScanRow } from '../src/ui/scan.ts';
import { statsCopy } from '../src/ui/stats-copy.ts';
import bars300308 from './fixtures/bars-300308-daily.json';

const bars: Bar[] = bars300308.bars;

describe('watchlist scan', () => {
  it('reads position, latest mark and trend off the same analysis as the chart', () => {
    const analysis = analyze(bars);
    const result = scanBars(bars);
    const hub = analysis.biHubs[analysis.biHubs.length - 1];
    const close = bars[bars.length - 1].close;
    expect(result.position).toBe(close > hub.zg ? 'above' : close < hub.zd ? 'below' : 'inside');
    const mark = analysis.biMarks[analysis.biMarks.length - 1];
    expect(result.mark?.kind).toBe(mark.kind);
    expect(result.mark?.barsAgo).toBe(bars.length - 1 - bars.findIndex((bar) => bar.time === mark.time));
    expect(result.trend).toBe(analysis.biTrends[analysis.biTrends.length - 1].kind);
  });

  it('reports no hub on a series too short to have one', () => {
    expect(scanBars(bars.slice(0, 5))).toEqual({ position: null, mark: null, trend: null });
    expect(scanLine({ position: null, mark: null, trend: null }, 'zh')).toBe('暂无中枢');
  });

  it('words a row in both languages', () => {
    const row = { position: 'above' as const, mark: { kind: 'buy3' as const, pending: true, barsAgo: 4 }, trend: 'up' as const };
    expect(scanLine(row, 'zh')).toBe('上涨 · 中枢上方 · 三买待确认（4 根前）');
    expect(scanLine(row, 'en')).toContain('above hub');
  });

  it('publishes every symbol and keeps going after a failure', async () => {
    const rows = new Map<string, ScanRow[]>();
    let running = 0;
    let peak = 0;
    await scanSymbols(['A', 'B', 'C', 'D'], async (symbol) => {
      running += 1;
      peak = Math.max(peak, running);
      await Promise.resolve();
      running -= 1;
      if (symbol === 'B') throw new Error('down');
      return bars;
    }, (symbol, row) => rows.set(symbol, [...(rows.get(symbol) ?? []), row]));
    expect(peak).toBeLessThanOrEqual(2);
    expect(rows.get('A')?.map((row) => row.status)).toEqual(['loading', 'ready']);
    expect(rows.get('B')?.map((row) => row.status)).toEqual(['loading', 'failed']);
    expect(rows.get('D')?.map((row) => row.status)).toEqual(['loading', 'ready']);
  });

  it('stops publishing once the scan is no longer current', async () => {
    const seen: string[] = [];
    let current = true;
    await scanSymbols(['A', 'B', 'C'], async () => { current = false; return bars; },
      (symbol, row) => { if (row.status !== 'loading') seen.push(symbol); }, undefined, () => current, 1);
    expect(seen).toEqual([]);
  });

  it('formats a statistics cell', () => {
    const cell = statsCopy('zh').cell({ horizon: 5, samples: 4, winRate: 0.75, mean: 0.0312, median: 0.02 });
    expect(cell).toBe('顺向 75% · 均值 +3.1% · 4 次');
    expect(statsCopy('en').cell({ horizon: 5, samples: 0, winRate: null, mean: null, median: null })).toBe('—');
  });
});
