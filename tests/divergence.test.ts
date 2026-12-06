import { describe, expect, it } from 'vitest';
import { computeMacd } from '../src/data/indicators.ts';
import { analyze } from '../src/engine/analyze.ts';
import { findFirstSecond, swingArea } from '../src/engine/divergence.ts';
import { findHubs, type Swing } from '../src/engine/hub.ts';
import type { Bar } from '../src/engine/types.ts';
import { divergenceLine, markNames } from '../src/ui/mark-copy.ts';
import bars300308 from './fixtures/bars-300308-daily.json';

const DAY = 86_400;

/** Closes through the given (bar index, price) knots, linearly, and the swings between knots from `from` on. */
function path(knots: Array<[number, number]>, from: number): { bars: Bar[]; swings: Swing[] } {
  const bars: Bar[] = [];
  for (let k = 0; k + 1 < knots.length; k += 1) {
    const [i0, p0] = knots[k];
    const [i1, p1] = knots[k + 1];
    for (let i = i0; i < i1 || (k + 2 === knots.length && i === i1); i += 1) {
      const close = p0 + ((p1 - p0) * (i - i0)) / (i1 - i0);
      bars.push({ time: i * DAY, open: close, high: close, low: close, close });
    }
  }
  const swings: Swing[] = [];
  for (let k = from; k + 1 < knots.length; k += 1) {
    const [i0, p0] = knots[k];
    const [i1, p1] = knots[k + 1];
    swings.push({
      id: `s-${swings.length + 1}`,
      direction: p1 > p0 ? 'up' : 'down',
      high: Math.max(p0, p1),
      low: Math.min(p0, p1),
      startTime: i0 * DAY,
      endTime: i1 * DAY,
    });
  }
  return { bars, swings };
}

// Flat warm-up, sharp fall a, a hub, then a slower fall c to a new low, a rebound and a retest.
const DOWN: Array<[number, number]> = [
  [0, 100], [45, 100], [53, 70], [59, 80], [65, 74], [71, 80], [95, 66], [103, 73], [109, 69], [115, 76],
];

describe('MACD area divergence', () => {
  it('sums only the histogram bars on the swing side', () => {
    const { bars, swings } = path(DOWN, 1);
    const macd = computeMacd(bars);
    const down = swingArea(swings[0], macd);
    expect(down).not.toBeNull();
    expect(down as number).toBeGreaterThan(0);
    expect(swingArea({ direction: 'up', startTime: swings[0].startTime, endTime: swings[0].endTime }, macd)).toBe(0);
  });

  it('returns null while the MACD is still warming up', () => {
    const { bars } = path(DOWN, 1);
    expect(swingArea({ direction: 'down', startTime: 5 * DAY, endTime: 20 * DAY }, computeMacd(bars))).toBeNull();
  });

  it('labels a first-class buy at the weaker new low and a second-class buy at the higher retest', () => {
    const { bars, swings } = path(DOWN, 1);
    const hubs = findHubs(swings, 'bi');
    expect(hubs[0].leaveDirection).toBe('down');
    const marks = findFirstSecond(swings, hubs, 'bi', bars);
    expect(marks.map((mark) => mark.kind)).toEqual(['buy1', 'buy2']);
    expect(marks[0]).toMatchObject({ price: 66, time: 95 * DAY, pending: false });
    expect(marks[0].divergence?.basis).toBe('range');
    expect(marks[0].divergence?.enterId).toBe('s-1');
    expect(marks[0].divergence?.leaveArea).toBeLessThan(marks[0].divergence?.enterArea as number);
    expect(marks[1]).toMatchObject({ price: 69, time: 109 * DAY, pending: false });
  });

  it('mirrors to first and second class sells', () => {
    const up = DOWN.map(([i, p]): [number, number] => [i, 200 - p]);
    const { bars, swings } = path(up, 1);
    const marks = findFirstSecond(swings, findHubs(swings, 'bi'), 'bi', bars);
    expect(marks.map((mark) => mark.kind)).toEqual(['sell1', 'sell2']);
    expect(marks[0].price).toBe(134);
    expect(marks[1].price).toBe(131);
  });

  it('gives no first-class mark when the leaving swing is stronger', () => {
    const strong: Array<[number, number]> = [
      [0, 100], [45, 100], [65, 85], [71, 92], [77, 88], [83, 92], [91, 50], [99, 60], [105, 55], [111, 62],
    ];
    const { bars, swings } = path(strong, 1);
    const hubs = findHubs(swings, 'bi');
    expect(hubs[0].leaveDirection).toBe('down');
    expect(findFirstSecond(swings, hubs, 'bi', bars)).toEqual([]);
  });

  it('gives no second-class mark when the retest breaks the first-class low', () => {
    const broken = DOWN.map(([i, p]): [number, number] => (i === 109 ? [i, 64] : [i, p]));
    const { bars, swings } = path(broken, 1);
    const marks = findFirstSecond(swings, findHubs(swings, 'bi'), 'bi', bars);
    expect(marks.map((mark) => mark.kind)).toEqual(['buy1']);
  });

  it('marks the tail swing as pending', () => {
    const { bars, swings } = path(DOWN.slice(0, 9), 1);
    const marks = findFirstSecond(swings, findHubs(swings, 'bi'), 'bi', bars);
    expect(marks.map((mark) => [mark.kind, mark.pending])).toEqual([['buy1', false], ['buy2', true]]);
  });

  it('keeps real-bar marks ordered by time and every first-class mark backed by a smaller area', () => {
    const analysis = analyze(bars300308.bars);
    const times = analysis.biMarks.map((mark) => mark.time);
    expect([...times].sort((a, b) => a - b)).toEqual(times);
    for (const mark of analysis.biMarks) {
      if (mark.kind === 'buy1' || mark.kind === 'sell1') {
        expect(mark.divergence).toBeDefined();
        expect(mark.divergence?.leaveArea).toBeLessThan(mark.divergence?.enterArea as number);
      } else {
        expect(mark.divergence).toBeUndefined();
      }
    }
  });

  it('names every mark kind and explains the divergence in both languages', () => {
    expect(Object.values(markNames('zh'))).toEqual(['一买', '二买', '三买', '一卖', '二卖', '三卖']);
    const { bars, swings } = path(DOWN, 1);
    const [first, second] = findFirstSecond(swings, findHubs(swings, 'bi'), 'bi', bars);
    expect(divergenceLine(first, 'zh')).toContain('盘整背驰');
    expect(divergenceLine(first, 'en')).toContain('Range divergence');
    expect(divergenceLine(second, 'zh')).toBeNull();
  });
});
