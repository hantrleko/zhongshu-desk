import type { Analysis, Bar, Mark } from './types.ts';

/** 区间套: a first-class point of the higher timeframe, and whether the lower one confirms it. */
export interface Nested {
  side: 'buy' | 'sell';
  higher: Mark;
  /** The higher leaving swing, widened to whole higher bars. The lower point has to fall inside. */
  from: number;
  to: number;
  /** Last same-side first-class point of the lower timeframe inside the window, if any. */
  lower: Mark | null;
}

function isFirst(mark: Mark): boolean {
  return mark.kind === 'buy1' || mark.kind === 'sell1' || mark.kind === 'buy1p' || mark.kind === 'sell1p';
}

/**
 * For every divergence point on higher-timeframe strokes, look inside its leaving stroke for a
 * lower-timeframe divergence point on the same side. A higher bar is stamped at its start, so
 * the window runs to the start of the higher bar after the stroke's last one.
 */
export function findNested(higherBars: readonly Bar[], higher: Analysis, lowerMarks: readonly Mark[]): Nested[] {
  const out: Nested[] = [];
  for (const mark of higher.biMarks) {
    if (!isFirst(mark) || !mark.divergence) continue;
    const leave = higher.bi.find((stroke) => stroke.id === mark.divergence?.leaveId);
    if (!leave) continue;
    const following = higherBars.find((bar) => bar.time > leave.endTime);
    const from = leave.startTime;
    const to = following ? following.time : Infinity;
    const side = mark.kind.startsWith('buy') ? 'buy' : 'sell';
    let lower: Mark | null = null;
    for (const candidate of lowerMarks) {
      if (!isFirst(candidate) || !candidate.kind.startsWith(side)) continue;
      if (candidate.time >= from && candidate.time < to) lower = candidate;
    }
    out.push({ side, higher: mark, from, to, lower });
  }
  return out;
}
