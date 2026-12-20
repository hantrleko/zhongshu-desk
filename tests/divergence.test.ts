import { describe, expect, it } from 'vitest';
import { computeMacd } from '../src/data/indicators.ts';
import { analyze, buildSuperSegments, levelView } from '../src/engine/analyze.ts';
import { findFirstSecond, pulledToZero, swingArea, swingForce } from '../src/engine/divergence.ts';
import { resolveEngineOptions } from '../src/engine/options.ts';
import { findHubs, type Swing } from '../src/engine/hub.ts';
import { MARK_KINDS, type Bar } from '../src/engine/types.ts';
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
    expect(Object.values(markNames('zh')).slice(0, 6)).toEqual(['一买', '二买', '三买', '一卖', '二卖', '三卖']);
    expect(Object.keys(markNames('zh')).sort()).toEqual([...MARK_KINDS].sort());
    expect(Object.keys(markNames('en')).sort()).toEqual([...MARK_KINDS].sort());
    const { bars, swings } = path(DOWN, 1);
    const [first, second] = findFirstSecond(swings, findHubs(swings, 'bi'), 'bi', bars);
    expect(divergenceLine(first, 'zh')).toContain('盘整背驰');
    expect(divergenceLine(first, 'en')).toContain('Range divergence');
    expect(divergenceLine(second, 'zh')).toBeNull();
  });

  it('keeps the published marks under default options and reports the measure used', () => {
    const { bars, swings } = path(DOWN, 1);
    const hubs = findHubs(swings, 'bi');
    const base = findFirstSecond(swings, hubs, 'bi', bars);
    expect(findFirstSecond(swings, hubs, 'bi', bars, resolveEngineOptions())).toEqual(base);
    expect(base[0].divergence?.metric).toBe('area');
  });

  it('renames a one-hub divergence when first-class points are reserved for trends', () => {
    const { bars, swings } = path(DOWN, 1);
    const hubs = findHubs(swings, 'bi');
    const marks = findFirstSecond(swings, hubs, 'bi', bars, resolveEngineOptions({ firstNeedsTrend: true }));
    expect(marks[0].kind).toBe('buy1p');
    expect(marks[0].divergence?.basis).toBe('range');
  });

  it('measures force by peak, slope and volume, and returns null without volume', () => {
    const { bars, swings } = path(DOWN, 1);
    const macd = computeMacd(bars);
    const swing = swings[swings.length - 2];
    for (const metric of ['peak', 'slope'] as const) expect(swingForce(swing, macd, bars, metric)).toBeGreaterThanOrEqual(0);
    expect(swingForce(swing, macd, bars, 'area')).toBe(swingArea(swing, macd));
    expect(swingForce(swing, macd, bars, 'volume')).toBeNull();
    const withVolume = bars.map((bar) => ({ ...bar, volume: 10 }));
    const count = bars.filter((bar) => bar.time >= swing.startTime && bar.time <= swing.endTime).length;
    expect(swingForce(swing, macd, withVolume, 'volume')).toBe(count * 10);
  });

  it('reads a zero-axis pull-back from DIF between the two swings', () => {
    const point = (time: number, macd: number) => ({ time, macd, signal: 0, histogram: 0 });
    const enter = { direction: 'down' as const, startTime: 1, endTime: 3, high: 10, low: 5 };
    const leave = { direction: 'down' as const, startTime: 6, endTime: 8, high: 7, low: 4 };
    expect(pulledToZero([point(1, -1), point(2, -4), point(3, -4), point(4, -3.5), point(5, -3), point(6, -3)], enter, leave)).toBe(false);
    expect(pulledToZero([point(1, -1), point(2, -4), point(3, -4), point(4, -2), point(5, -0.5), point(6, -1)], enter, leave)).toBe(true);
    expect(pulledToZero([point(1, -1), point(2, -4), point(3, -4), point(4, -2), point(5, 0.2), point(6, -1)], enter, leave)).toBe(true);
    expect(pulledToZero([], enter, leave)).toBe(false);
  });

  it('adds quasi second and third class points only when asked', () => {
    const analysis = analyze(bars300308.bars);
    const quasi = analyze(bars300308.bars, { quasiMarks: true });
    const kinds = (marks: { kind: string }[]): string[] => marks.map((mark) => mark.kind);
    expect(kinds(analysis.biMarks).some((kind) => kind.endsWith('s'))).toBe(false);
    const base = quasi.biMarks.filter((mark) => !mark.kind.endsWith('s'));
    expect(base).toEqual(analysis.biMarks);
    for (const mark of quasi.biMarks.filter((item) => item.kind === 'buy3s')) {
      const hub = quasi.biHubs.find((item) => item.id === mark.hubId);
      expect(mark.price).toBeGreaterThan(hub?.zg ?? Infinity);
    }
    for (const side of ['buy', 'sell'] as const) {
      for (const mark of quasi.biMarks.filter((item) => item.kind === `${side}3s`)) {
        const third = quasi.biMarks.find((item) => item.kind === `${side}3` && item.hubId === mark.hubId);
        expect(third).toBeDefined();
        const index = quasi.bi.findIndex((stroke) => stroke.endTime === mark.time);
        const between = quasi.bi[index - 1];
        const left = quasi.bi[index - 3];
        if (side === 'buy') {
          expect(mark.price).toBeGreaterThan(third?.price ?? Infinity);
          expect(between.high).toBeGreaterThan(left.high);
        } else {
          expect(mark.price).toBeLessThan(third?.price ?? -Infinity);
          expect(between.low).toBeLessThan(left.low);
        }
      }
    }
  });

  it('never adds marks when a rule is tightened', () => {
    const base = analyze(bars300308.bars).biMarks.length;
    for (const key of ['divergenceTight', 'divergenceZeroPull', 'secondRetraceLimit'] as const) {
      expect(analyze(bars300308.bars, { [key]: true }).biMarks.length).toBeLessThanOrEqual(base);
    }
  });
});

describe('higher levels and stroke details', () => {
  const zig = (count: number, amplitude: (index: number) => number): Bar[] => {
    const bars: Bar[] = [];
    let price = 100;
    for (let leg = 0; leg < count; leg += 1) {
      const step = (leg % 2 === 0 ? 1 : -1) * amplitude(leg);
      for (let i = 0; i < 6; i += 1) {
        price += step / 6;
        bars.push({ time: (bars.length + 1) * DAY, open: price - step / 12, high: price + 0.4 + Math.abs(step) / 12, low: price - 0.4 - Math.abs(step) / 12, close: price });
      }
    }
    return bars;
  };

  it('reports a hub of nine swings as a higher-level hub only when asked', () => {
    const bars = zig(16, () => 10);
    const plain = analyze(bars);
    const long = plain.biHubs.filter((hub) => hub.memberIds.length >= 9);
    expect(long.length).toBeGreaterThan(0);
    expect(plain.biUpgrades.some((item) => item.cause === 'nine')).toBe(false);
    const nine = analyze(bars, { hubNineUpgrade: true }).biUpgrades.filter((item) => item.cause === 'nine');
    expect(nine.map((item) => item.hubIds[0])).toEqual(long.map((hub) => hub.id));
    expect(nine[0].high).toBe(long[0].zg);
    expect(nine[0].low).toBe(long[0].zd);
  });

  it('builds segments of segments from the same rule and keeps them inside their members', () => {
    const analysis = analyze(bars300308.bars);
    expect(buildSuperSegments(analysis.segments, resolveEngineOptions())).toEqual(analysis.superSegments);
    const ids = new Set(analysis.segments.map((segment) => segment.id));
    for (const item of analysis.superSegments) {
      expect(item.id.startsWith('super-')).toBe(true);
      expect(item.biIds.length).toBeGreaterThanOrEqual(3);
      expect(item.biIds.every((id) => ids.has(id))).toBe(true);
    }
    expect(levelView(analysis, 'super').hubs).toBe(analysis.superHubs);
    expect(analysis.superHubs.every((hub) => hub.level === 'super')).toBe(true);
  });

  it('counts a gap as one more bar for new-style strokes, never fewer strokes', () => {
    const base = analyze(bars300308.bars, { biMode: 'new' }).bi.length;
    const gap = analyze(bars300308.bars, { biMode: 'new', biGapAsBar: true }).bi.length;
    expect(gap).toBeGreaterThanOrEqual(base);
    expect(analyze(bars300308.bars, { biGapAsBar: true }).bi).toEqual(analyze(bars300308.bars).bi);
  });
});
