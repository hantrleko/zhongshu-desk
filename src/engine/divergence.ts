import { computeMacd, type MacdPoint } from '../data/indicators.ts';
import type { Swing } from './hub.ts';
import { DEFAULT_ENGINE_OPTIONS, DIVERGENCE_TIGHT_RATIO, SECOND_RETRACE_LIMIT, ZERO_PULL_RATIO, type EngineOptions, type ForceMetric } from './options.ts';
import type { Bar, Direction, Hub, HubLevel, Mark, Segment } from './types.ts';

/**
 * MACD histogram area of one swing: the sum of same-sign bars between its two ends, inclusive.
 * A down swing sums the negative bars, an up swing the positive ones. Null when the MACD
 * has not started by the swing's first bar, so a warm-up gap never looks like a small area.
 */
export function swingArea(swing: Pick<Swing, 'direction' | 'startTime' | 'endTime'>, macd: readonly MacdPoint[]): number | null {
  if (macd.length === 0 || macd[0].time > swing.startTime) return null;
  let area = 0;
  for (const point of macd) {
    if (point.time < swing.startTime) continue;
    if (point.time > swing.endTime) break;
    if (swing.direction === 'down' && point.histogram < 0) area -= point.histogram;
    if (swing.direction === 'up' && point.histogram > 0) area += point.histogram;
  }
  return area;
}

type ForceSwing = Pick<Swing, 'direction' | 'startTime' | 'endTime' | 'high' | 'low'>;

/**
 * Force of one swing under the chosen measure. `area` is the MACD histogram area, `peak` the
 * tallest same-sign histogram bar, `slope` the price travelled per bar as a share of the starting
 * price, `volume` the traded volume. Null when the data for that measure is missing.
 */
export function swingForce(swing: ForceSwing, macd: readonly MacdPoint[], bars: readonly Bar[], metric: ForceMetric): number | null {
  if (metric === 'area') return swingArea(swing, macd);
  if (metric === 'peak') {
    if (macd.length === 0 || macd[0].time > swing.startTime) return null;
    let peak = 0;
    for (const point of macd) {
      if (point.time < swing.startTime) continue;
      if (point.time > swing.endTime) break;
      if (swing.direction === 'down' && point.histogram < 0) peak = Math.max(peak, -point.histogram);
      if (swing.direction === 'up' && point.histogram > 0) peak = Math.max(peak, point.histogram);
    }
    return peak;
  }
  let count = 0;
  let volume = 0;
  let hasVolume = true;
  for (const bar of bars) {
    if (bar.time < swing.startTime) continue;
    if (bar.time > swing.endTime) break;
    count += 1;
    if (typeof bar.volume === 'number' && Number.isFinite(bar.volume)) volume += bar.volume;
    else hasVolume = false;
  }
  if (count === 0) return null;
  if (metric === 'volume') return hasVolume ? volume : null;
  const from = swing.direction === 'up' ? swing.low : swing.high;
  return from > 0 ? (swing.high - swing.low) / from / count : null;
}

/**
 * 回拉零轴: between the entering and the leaving swing DIF has to cross zero, or come back to
 * within a quarter of the largest |DIF| the entering swing reached.
 */
export function pulledToZero(macd: readonly MacdPoint[], enter: ForceSwing, leave: ForceSwing): boolean {
  let enterPeak = 0;
  let nearest = Infinity;
  let positive = false;
  let negative = false;
  for (const point of macd) {
    if (point.time < enter.startTime) continue;
    if (point.time > leave.startTime) break;
    if (point.time <= enter.endTime) enterPeak = Math.max(enterPeak, Math.abs(point.macd));
    if (point.time >= enter.endTime) {
      nearest = Math.min(nearest, Math.abs(point.macd));
      if (point.macd >= 0) positive = true;
      if (point.macd <= 0) negative = true;
    }
  }
  if (nearest === Infinity) return false;
  return (positive && negative) || nearest <= enterPeak * ZERO_PULL_RATIO;
}

function isPending(swings: readonly Swing[], index: number, level: HubLevel): boolean {
  if (index !== swings.length - 1) return false;
  return level === 'segment' ? (swings[index] as Segment).finished === false : true;
}

function sameDirectionTrend(previous: Hub | undefined, hub: Hub, direction: Direction): boolean {
  if (!previous || previous.leaveDirection !== direction) return false;
  return direction === 'down' ? previous.zd > hub.zg : previous.zg < hub.zd;
}

const MAX_QUASI_SECOND = 2;

/**
 * First and second class labels from divergence.
 *
 * For a hub that was left, the leaving swing `c` is compared with the entering swing `a`
 * of the same direction (the first member when it points that way, else the swing before it).
 * `c` must print a new extreme beyond everything from `a` on, with a smaller force than `a`.
 * That end of `c` is the first-class point. The basis is `trend` when the previous hub was left
 * the same way and does not overlap this one, otherwise `range` (盘整背驰).
 * The second-class point is the next same-direction swing after the rebound that does not
 * break the first-class extreme. With `quasiMarks`, up to two later swings that still hold the
 * first-class extreme and overlap the second-class swing are quasi second-class points.
 */
export function findFirstSecond(
  swings: readonly Swing[],
  hubs: readonly Hub[],
  level: HubLevel,
  bars: readonly Bar[],
  options: EngineOptions = DEFAULT_ENGINE_OPTIONS,
): Mark[] {
  const marks: Mark[] = [];
  if (hubs.length === 0) return marks;
  const macd = computeMacd(bars);
  if (macd.length === 0) return marks;
  const metric = options.forceMetric;
  let previous: Hub | undefined;
  for (const hub of hubs) {
    const before = previous;
    previous = hub;
    if (hub.level !== level || hub.leaveDirection === 'none') continue;
    const direction = hub.leaveDirection;
    let leaveIndex = hub.endSwing + 1;
    if (leaveIndex >= swings.length) continue;
    if (swings[leaveIndex].direction !== direction) leaveIndex = hub.endSwing;
    const enterIndex = swings[hub.startSwing].direction === direction ? hub.startSwing : hub.startSwing - 1;
    if (enterIndex < 0 || enterIndex >= leaveIndex) continue;
    const enter = swings[enterIndex];
    const leave = swings[leaveIndex];
    if (enter.direction !== direction || leave.direction !== direction) continue;

    let priorLow = Infinity;
    let priorHigh = -Infinity;
    for (let i = enterIndex; i < leaveIndex; i += 1) {
      priorLow = Math.min(priorLow, swings[i].low);
      priorHigh = Math.max(priorHigh, swings[i].high);
    }
    const newExtreme = direction === 'down' ? leave.low < priorLow : leave.high > priorHigh;
    if (!newExtreme) continue;

    const enterArea = swingForce(enter, macd, bars, metric);
    const leaveArea = swingForce(leave, macd, bars, metric);
    if (enterArea === null || leaveArea === null) continue;
    if (!(leaveArea < enterArea * (options.divergenceTight ? DIVERGENCE_TIGHT_RATIO : 1))) continue;
    if (options.divergenceZeroPull && !pulledToZero(macd, enter, leave)) continue;

    const buy = direction === 'down';
    const basis = sameDirectionTrend(before, hub, direction) ? 'trend' : 'range';
    const quiet = options.firstNeedsTrend && basis === 'range';
    const firstPrice = buy ? leave.low : leave.high;
    marks.push({
      kind: quiet ? (buy ? 'buy1p' : 'sell1p') : (buy ? 'buy1' : 'sell1'),
      time: leave.endTime,
      price: firstPrice,
      hubId: hub.id,
      level,
      pending: isPending(swings, leaveIndex, level),
      divergence: { basis, enterId: enter.id, leaveId: leave.id, enterArea, leaveArea, metric },
    });

    const retestIndex = leaveIndex + 2;
    const rebound = swings[leaveIndex + 1];
    const retest = swings[retestIndex];
    if (!rebound || !retest || retest.direction !== direction) continue;
    const holds = buy ? retest.low > firstPrice : retest.high < firstPrice;
    if (!holds) continue;
    if (options.secondRetraceLimit) {
      const travelled = buy ? rebound.high - firstPrice : firstPrice - rebound.low;
      const givenBack = buy ? rebound.high - retest.low : retest.high - rebound.low;
      if (!(travelled > 0) || givenBack / travelled > SECOND_RETRACE_LIMIT) continue;
    }
    marks.push({
      kind: buy ? 'buy2' : 'sell2',
      time: retest.endTime,
      price: buy ? retest.low : retest.high,
      hubId: hub.id,
      level,
      pending: isPending(swings, retestIndex, level),
    });
    if (!options.quasiMarks) continue;
    for (let step = 1; step <= MAX_QUASI_SECOND; step += 1) {
      const index = retestIndex + step * 2;
      const later = swings[index];
      if (!later) break;
      const stillHolds = buy ? later.low > firstPrice : later.high < firstPrice;
      const overlaps = later.low <= retest.high && later.high >= retest.low;
      if (!stillHolds || !overlaps) break;
      marks.push({
        kind: buy ? 'buy2s' : 'sell2s',
        time: later.endTime,
        price: buy ? later.low : later.high,
        hubId: hub.id,
        level,
        pending: isPending(swings, index, level),
      });
    }
  }
  return marks;
}
