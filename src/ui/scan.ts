import { analyze } from '../engine/analyze.ts';
import type { EngineOptions } from '../engine/options.ts';
import type { Bar, Mark, TrendType } from '../engine/types.ts';
import type { Lang } from '../i18n.ts';
import { markNames } from './mark-copy.ts';
import { trendKindName } from './trend-copy.ts';

export interface ScanResult {
  /** Last close against the latest stroke hub's ZD–ZG; null when there is no hub yet. */
  position: 'above' | 'inside' | 'below' | null;
  /** Latest mark and how many bars back it sits. */
  mark: { kind: Mark['kind']; pending: boolean; barsAgo: number } | null;
  trend: TrendType['kind'] | null;
}

/** Structure state of one series at stroke level, read off the same engine as the chart. */
export function scanBars(bars: readonly Bar[], options?: Partial<EngineOptions>): ScanResult {
  const analysis = analyze(bars, options);
  const hub = analysis.biHubs[analysis.biHubs.length - 1];
  const close = bars[bars.length - 1]?.close;
  const last = analysis.biMarks[analysis.biMarks.length - 1];
  const trend = analysis.biTrends[analysis.biTrends.length - 1];
  return {
    position: !hub || close === undefined ? null : close > hub.zg ? 'above' : close < hub.zd ? 'below' : 'inside',
    mark: last
      ? { kind: last.kind, pending: last.pending, barsAgo: bars.filter((bar) => bar.time > last.time).length }
      : null,
    trend: trend ? trend.kind : null,
  };
}

export type ScanRow = { status: 'loading' | 'failed' } | { status: 'ready'; result: ScanResult };

/** Scan symbols a few at a time so public feeds are not hit all at once. One failure does not stop the rest. */
export async function scanSymbols(
  symbols: readonly string[],
  loadBars: (symbol: string) => Promise<readonly Bar[]>,
  publish: (symbol: string, row: ScanRow) => void,
  options?: Partial<EngineOptions>,
  isCurrent: () => boolean = () => true,
  width = 2,
): Promise<void> {
  const queue = [...symbols];
  for (const symbol of queue) publish(symbol, { status: 'loading' });
  const worker = async (): Promise<void> => {
    for (let symbol = queue.shift(); symbol !== undefined; symbol = queue.shift()) {
      if (!isCurrent()) return;
      let row: ScanRow;
      try {
        row = { status: 'ready', result: scanBars(await loadBars(symbol), options) };
      } catch {
        row = { status: 'failed' };
      }
      if (isCurrent()) publish(symbol, row);
    }
  };
  await Promise.all(Array.from({ length: Math.max(1, width) }, worker));
}

export function scanCopy(lang: Lang): { run: string; running: string; tip: string; failed: string; loading: string } {
  return lang === 'zh'
    ? { run: '扫描结构', running: '扫描中…', tip: '按日线、笔级别逐个读取自选的结构状态。只是状态清单，不是选股建议。', failed: '未取到', loading: '…' }
    : { run: 'Scan structure', running: 'Scanning…', tip: 'Reads each watchlist symbol on daily bars at stroke level. A state list, not a stock pick.', failed: 'unavailable', loading: '…' };
}

export function scanLine(result: ScanResult, lang: Lang): string {
  const zh = lang === 'zh';
  const parts: string[] = [];
  if (result.trend) parts.push(trendKindName(result.trend, lang));
  if (result.position) {
    const words = zh
      ? { above: '中枢上方', inside: '中枢内', below: '中枢下方' }
      : { above: 'above hub', inside: 'inside hub', below: 'below hub' };
    parts.push(words[result.position]);
  } else {
    parts.push(zh ? '暂无中枢' : 'no hub yet');
  }
  if (result.mark) {
    const name = markNames(lang)[result.mark.kind];
    const pending = result.mark.pending ? (zh ? '待确认' : ' pending') : '';
    parts.push(zh ? `${name}${pending}（${result.mark.barsAgo} 根前）` : `${name}${pending} (${result.mark.barsAgo} bars ago)`);
  }
  return parts.join(' · ');
}
