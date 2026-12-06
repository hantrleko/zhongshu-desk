import { computeMacd, type MacdPoint } from '../data/indicators.ts';
import type { Swing } from './hub.ts';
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

function isPending(swings: readonly Swing[], index: number, level: HubLevel): boolean {
  if (index !== swings.length - 1) return false;
  return level === 'segment' ? (swings[index] as Segment).finished === false : true;
}

function sameDirectionTrend(previous: Hub | undefined, hub: Hub, direction: Direction): boolean {
  if (!previous || previous.leaveDirection !== direction) return false;
  return direction === 'down' ? previous.zd > hub.zg : previous.zg < hub.zd;
}

/**
 * First and second class labels from MACD area divergence.
 *
 * For a hub that was left, the leaving swing `c` is compared with the entering swing `a`
 * of the same direction (the first member when it points that way, else the swing before it).
 * `c` must print a new extreme beyond everything from `a` on, with a smaller MACD area than `a`.
 * That end of `c` is the first-class point. The basis is `trend` when the previous hub was left
 * the same way and does not overlap this one, otherwise `range` (盘整背驰).
 * The second-class point is the next same-direction swing after the rebound that does not
 * break the first-class extreme.
 */
export function findFirstSecond(
  swings: readonly Swing[],
  hubs: readonly Hub[],
  level: HubLevel,
  bars: readonly Bar[],
): Mark[] {
  const marks: Mark[] = [];
  if (hubs.length === 0) return marks;
  const macd = computeMacd(bars);
  if (macd.length === 0) return marks;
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

    const enterArea = swingArea(enter, macd);
    const leaveArea = swingArea(leave, macd);
    if (enterArea === null || leaveArea === null || !(leaveArea < enterArea)) continue;

    const buy = direction === 'down';
    const firstPrice = buy ? leave.low : leave.high;
    marks.push({
      kind: buy ? 'buy1' : 'sell1',
      time: leave.endTime,
      price: firstPrice,
      hubId: hub.id,
      level,
      pending: isPending(swings, leaveIndex, level),
      divergence: {
        basis: sameDirectionTrend(before, hub, direction) ? 'trend' : 'range',
        enterId: enter.id,
        leaveId: leave.id,
        enterArea,
        leaveArea,
      },
    });

    const retestIndex = leaveIndex + 2;
    const retest = swings[retestIndex];
    if (!retest || retest.direction !== direction) continue;
    const holds = buy ? retest.low > firstPrice : retest.high < firstPrice;
    if (!holds) continue;
    marks.push({
      kind: buy ? 'buy2' : 'sell2',
      time: retest.endTime,
      price: buy ? retest.low : retest.high,
      hubId: hub.id,
      level,
      pending: isPending(swings, retestIndex, level),
    });
  }
  return marks;
}
