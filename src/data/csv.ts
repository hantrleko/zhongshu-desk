import type { Bar } from '../engine/types.ts';

export interface CsvResult {
  bars: Bar[];
  /** Data rows that could not be read as a bar. */
  skipped: number;
}

const COLUMNS: Record<'time' | 'open' | 'high' | 'low' | 'close' | 'volume', readonly string[]> = {
  time: ['date', 'time', 'datetime', 'timestamp', 'trade_date', 'day', '日期', '时间', '交易日期'],
  open: ['open', 'o', '开盘', '开盘价'],
  high: ['high', 'h', '最高', '最高价'],
  low: ['low', 'l', '最低', '最低价'],
  close: ['close', 'c', '收盘', '收盘价'],
  volume: ['volume', 'vol', 'v', '成交量'],
};

/** Unix seconds from `2024-01-31`, `2024/1/31 09:30`, `20240131`, or a Unix stamp in seconds or milliseconds. */
export function parseCsvTime(text: string): number | null {
  const value = text.trim().replace(/^"|"$/g, '');
  if (/^\d{8}$/.test(value)) {
    const time = Date.UTC(Number(value.slice(0, 4)), Number(value.slice(4, 6)) - 1, Number(value.slice(6, 8))) / 1000;
    return Number.isFinite(time) ? time : null;
  }
  if (/^\d{9,10}$/.test(value)) return Number(value);
  if (/^\d{12,13}$/.test(value)) return Math.floor(Number(value) / 1000);
  const match = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:[T\s]+(\d{1,2}):(\d{2})(?::(\d{2}))?)?/.exec(value);
  if (!match) return null;
  const [, y, m, d, hh, mm, ss] = match;
  const time = Date.UTC(Number(y), Number(m) - 1, Number(d), Number(hh ?? 0), Number(mm ?? 0), Number(ss ?? 0)) / 1000;
  return Number.isFinite(time) ? time : null;
}

/**
 * Read OHLC bars from CSV text. Columns are found by header name in English or Chinese; without
 * a header the order is time, open, high, low, close, volume. Rows are sorted by time, a repeated
 * time keeps its last row, and rows that are not a valid bar are counted and dropped.
 */
export function parseCsvBars(text: string): CsvResult {
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/).filter((line) => line.trim() !== '');
  if (lines.length === 0) return { bars: [], skipped: 0 };
  const delimiter = [',', '\t', ';'].find((mark) => lines[0].includes(mark)) ?? ',';
  const cells = (line: string): string[] => line.split(delimiter).map((cell) => cell.trim().replace(/^"|"$/g, ''));
  const head = cells(lines[0]).map((cell) => cell.toLowerCase());
  const hasHeader = parseCsvTime(head[0] ?? '') === null;
  const index = { time: 0, open: 1, high: 2, low: 3, close: 4, volume: 5 };
  if (hasHeader) {
    for (const key of Object.keys(COLUMNS) as Array<keyof typeof COLUMNS>) index[key] = head.findIndex((cell) => COLUMNS[key].includes(cell));
    if (index.time < 0 || index.open < 0 || index.high < 0 || index.low < 0 || index.close < 0) {
      return { bars: [], skipped: lines.length - 1 };
    }
  }
  const byTime = new Map<number, Bar>();
  let skipped = 0;
  for (const line of lines.slice(hasHeader ? 1 : 0)) {
    const row = cells(line);
    const time = parseCsvTime(row[index.time] ?? '');
    const number = (at: number): number => (row[at] === undefined || row[at] === '' ? NaN : Number(row[at].replace(/,/g, '')));
    const open = number(index.open);
    const high = number(index.high);
    const low = number(index.low);
    const close = number(index.close);
    const ok = time !== null && [open, high, low, close].every(Number.isFinite) && high >= low && open <= high && open >= low && close <= high && close >= low;
    if (!ok) {
      skipped += 1;
      continue;
    }
    const bar: Bar = { time, open, high, low, close };
    const volume = index.volume >= 0 ? number(index.volume) : NaN;
    if (Number.isFinite(volume) && volume >= 0) bar.volume = volume;
    byTime.set(time, bar);
  }
  return { bars: [...byTime.values()].sort((a, b) => a.time - b.time), skipped };
}
