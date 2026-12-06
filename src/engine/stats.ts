import { analyze } from './analyze.ts';
import type { EngineOptions } from './options.ts';
import type { Bar, HubLevel, Mark } from './types.ts';

export interface MarkEvent {
  kind: Mark['kind'];
  /** Time of the price point the mark sits on. */
  markTime: number;
  /** Index of the bar on which the mark first showed up; always at or after the mark itself. */
  seenIndex: number;
  /** Close of that bar: the first price a reader could have acted on. */
  seenPrice: number;
  /** Still present when every bar is known. */
  kept: boolean;
}

/** Marks need some structure first; walking starts here to save work. */
const WALK_FROM = 30;

/**
 * Walk the series one bar at a time and record each mark on the bar where it first appears.
 * Nothing here uses bars after `seenIndex`, so later numbers carry no hindsight about the mark.
 */
export function walkForwardMarks(
  bars: readonly Bar[],
  level: HubLevel,
  options?: Partial<EngineOptions>,
): MarkEvent[] {
  const events = new Map<string, MarkEvent>();
  let final = new Set<string>();
  for (let count = Math.min(WALK_FROM, bars.length); count <= bars.length; count += 1) {
    let marks: Mark[];
    try {
      const analysis = analyze(bars.slice(0, count), options);
      marks = level === 'bi' ? analysis.biMarks : analysis.segmentMarks;
    } catch {
      return [];
    }
    final = new Set();
    for (const mark of marks) {
      const key = `${mark.kind}@${mark.time}`;
      final.add(key);
      if (!events.has(key)) {
        events.set(key, { kind: mark.kind, markTime: mark.time, seenIndex: count - 1, seenPrice: bars[count - 1].close, kept: false });
      }
    }
  }
  for (const [key, event] of events) event.kept = final.has(key);
  return [...events.values()].sort((a, b) => a.seenIndex - b.seenIndex);
}

export interface HorizonStat {
  horizon: number;
  /** Events with at least `horizon` bars after them. */
  samples: number;
  /** Share of samples that moved the mark's way: up after a buy, down after a sell. */
  winRate: number | null;
  /** Mean move in the mark's direction, as a fraction. */
  mean: number | null;
  median: number | null;
}

export interface KindStat {
  kind: Mark['kind'];
  count: number;
  kept: number;
  horizons: HorizonStat[];
}

export const STAT_HORIZONS = [5, 10, 20] as const;

const KINDS: Mark['kind'][] = ['buy1', 'buy2', 'buy3', 'sell1', 'sell2', 'sell3'];

function middle(sorted: number[]): number {
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

/** Forward moves measured from the close of the bar where each mark first appeared. */
export function markStats(
  events: readonly MarkEvent[],
  bars: readonly Bar[],
  horizons: readonly number[] = STAT_HORIZONS,
): KindStat[] {
  const out: KindStat[] = [];
  for (const kind of KINDS) {
    const mine = events.filter((event) => event.kind === kind);
    if (mine.length === 0) continue;
    const sign = kind.startsWith('buy') ? 1 : -1;
    out.push({
      kind,
      count: mine.length,
      kept: mine.filter((event) => event.kept).length,
      horizons: horizons.map((horizon) => {
        const moves = mine
          .filter((event) => event.seenIndex + horizon < bars.length && event.seenPrice > 0)
          .map((event) => sign * (bars[event.seenIndex + horizon].close / event.seenPrice - 1))
          .sort((a, b) => a - b);
        if (moves.length === 0) return { horizon, samples: 0, winRate: null, mean: null, median: null };
        return {
          horizon,
          samples: moves.length,
          winRate: moves.filter((move) => move > 0).length / moves.length,
          mean: moves.reduce((sum, move) => sum + move, 0) / moves.length,
          median: middle(moves),
        };
      }),
    });
  }
  return out;
}
