import { markNames } from '../src/ui/mark-copy.ts';
import { describe, expect, it } from 'vitest';
import { analyze } from '../src/engine/analyze.ts';
import { fixtures } from '../src/data/fixtures.ts';
import { applyTimeframe } from '../src/data/resample.ts';
import { formatBarClock, formatDay, formatDayNowrap, formatDayRange, formatUtcDateTime } from '../src/format.ts';
import {
  applyLayerVisibility,
  canSelectTimeframe,
  emptyHubReason,
  lastBarClock,
  markAnchor,
  markChartLabel,
  partitionLastSwing,
  recentVisibleLogicalRange,
  resolveShownTimeframe,
} from '../src/ui/clarity.ts';

describe('shown timeframe on lessons versus live quotes', () => {
  it('keeps daily and weekly on a lesson, and does not leave a minute chip selected', () => {
    expect(resolveShownTimeframe('D', false)).toBe('D');
    expect(resolveShownTimeframe('W', false)).toBe('W');
    expect(resolveShownTimeframe('5m', false)).toBe('D');
    expect(resolveShownTimeframe('15m', false)).toBe('D');
    expect(resolveShownTimeframe('30m', false)).toBe('D');
    expect(resolveShownTimeframe('1h', false)).toBe('D');
  });

  it('keeps the requested public-quote interval, including minutes', () => {
    expect(resolveShownTimeframe('5m', true)).toBe('5m');
    expect(resolveShownTimeframe('1h', true)).toBe('1h');
    expect(resolveShownTimeframe('W', true)).toBe('W');
  });
});

describe('minute chip selection on lessons', () => {
  it('rejects a lesson click on 5m, 15m, 30m, or 1h, and keeps D and W', () => {
    expect(canSelectTimeframe('5m', false)).toBe(false);
    expect(canSelectTimeframe('15m', false)).toBe(false);
    expect(canSelectTimeframe('30m', false)).toBe(false);
    expect(canSelectTimeframe('1h', false)).toBe(false);
    expect(canSelectTimeframe('D', false)).toBe(true);
    expect(canSelectTimeframe('W', false)).toBe(true);
  });

  it('allows every public-quote interval, including minutes', () => {
    expect(canSelectTimeframe('5m', true)).toBe(true);
    expect(canSelectTimeframe('15m', true)).toBe(true);
    expect(canSelectTimeframe('D', true)).toBe(true);
    expect(canSelectTimeframe('W', true)).toBe(true);
  });
});

describe('layer visibility', () => {
  const data = {
    bi: ['stroke'],
    segments: ['seg'],
    hubs: ['hub'],
    marks: ['mark'],
  };

  it('clears every overlay on hide-all without mutating the source', () => {
    const hidden = applyLayerVisibility(
      { bi: false, seg: false, zs: false, bsp: false },
      data,
    );
    expect(hidden).toEqual({ bi: [], segments: [], hubs: [], marks: [] });
    expect(data).toEqual({ bi: ['stroke'], segments: ['seg'], hubs: ['hub'], marks: ['mark'] });
  });

  it('restores the same overlay objects on show-all', () => {
    const shown = applyLayerVisibility(
      { bi: true, seg: true, zs: true, bsp: true },
      data,
    );
    expect(shown.bi).toBe(data.bi);
    expect(shown.segments).toBe(data.segments);
    expect(shown.hubs).toBe(data.hubs);
    expect(shown.marks).toBe(data.marks);
  });
});

describe('bar clock', () => {
  // 20:00 UTC on 23 Feb 2024 is already 04:00 on 24 Feb in UTC+8.
  const lateUtc = Date.UTC(2024, 1, 23, 20, 0, 0) / 1000;

  it('prints the source UTC date, not a later local calendar day', () => {
    expect(formatDay(lateUtc)).toBe('2024-02-23');
    expect(formatUtcDateTime(lateUtc)).toBe('2024-02-23 20:00');
    expect(formatBarClock(lateUtc, false)).toBe('2024-02-23 UTC');
    expect(formatBarClock(lateUtc, true)).toBe('2024-02-23 20:00 UTC');
  });

  it('uses the last bar time when one exists, and stays silent when the series is empty', () => {
    const last = fixtures[0].bars[fixtures[0].bars.length - 1];
    expect(lastBarClock(last, 'D')).toBe(`${formatDay(last.time)} UTC`);
    expect(lastBarClock(last, '5m')).toBe(`${formatUtcDateTime(last.time)} UTC`);
    expect(lastBarClock(undefined, 'D')).toBeNull();
  });

  it('keeps a display date from wrapping after the year hyphen', () => {
    const lateUtc = Date.UTC(2025, 8, 23, 0, 0, 0) / 1000;
    const later = Date.UTC(2025, 10, 20, 0, 0, 0) / 1000;
    expect(formatDay(lateUtc)).toBe('2025-09-23');
    expect(formatDayNowrap(lateUtc)).toBe('2025\u201109\u201123');
    expect(formatDayNowrap(lateUtc)).not.toContain('-');
    expect(formatDayRange(lateUtc, later)).toBe('2025\u201109\u201123 → 2025\u201111\u201120');
    expect(formatDayRange(lateUtc, later)).toContain(' → ');
  });
});

describe('empty hub reasons', () => {
  it('explains lesson 3 from the actual stroke count, without inventing a hub', () => {
    const analysis = analyze(fixtures[2].bars);
    expect(analysis.biHubs).toEqual([]);
    const reason = emptyHubReason({
      level: 'bi',
      barCount: fixtures[2].bars.length,
      strokeCount: analysis.bi.length,
      segmentCount: analysis.segments.length,
      finishedSegments: 0,
      timeframe: 'D',
    });
    expect(reason).toEqual({ kind: 'need-strokes', bars: 11, strokes: 2 });
  });

  it('explains a weekly lesson that has candles but no strokes', () => {
    const weekly = applyTimeframe(fixtures[0].bars, 'W');
    const analysis = analyze(weekly);
    expect(analysis.bi).toHaveLength(0);
    expect(analysis.biHubs).toEqual([]);
    const reason = emptyHubReason({
      level: 'bi',
      barCount: weekly.length,
      strokeCount: analysis.bi.length,
      segmentCount: analysis.segments.length,
      finishedSegments: 0,
      timeframe: 'W',
    });
    expect(reason).toEqual({ kind: 'weekly-no-structure', bars: 8, strokes: 0 });
  });

  it('explains a missing segment hub from the actual segment count', () => {
    const analysis = analyze(fixtures[0].bars);
    expect(analysis.segmentHubs).toEqual([]);
    const finished = analysis.segments.filter((segment) => segment.finished).length;
    const reason = emptyHubReason({
      level: 'segment',
      barCount: fixtures[0].bars.length,
      strokeCount: analysis.bi.length,
      segmentCount: analysis.segments.length,
      finishedSegments: finished,
      timeframe: 'D',
    });
    expect(reason).toEqual({ kind: 'need-segments', segments: 1, finished: 0 });
  });
});

describe('chart marks and the last stroke', () => {
  it('labels third-class marks with buy or sell words, not a shared digit', () => {
    expect(markChartLabel('buy3', markNames('zh'))).toBe('三买');
    expect(markChartLabel('sell3', markNames('zh'))).toBe('三卖');
    expect(markChartLabel('buy1', markNames('zh'))).toBe('一买');
    expect(markChartLabel('sell2', markNames('en'))).toBe('2nd sell');
  });

  it('places the buy word under the valley and the sell word above the peak', () => {
    expect(markAnchor('buy3')).toBe('below');
    expect(markAnchor('sell3')).toBe('above');
    expect(markAnchor('buy1')).toBe('below');
    expect(markAnchor('sell2')).toBe('above');
  });

  it('treats only the last stroke as unconfirmed', () => {
    expect(partitionLastSwing([])).toEqual({ confirmed: [], unconfirmed: [] });
    expect(partitionLastSwing(['a'])).toEqual({ confirmed: [], unconfirmed: ['a'] });
    expect(partitionLastSwing(['a', 'b', 'c'])).toEqual({ confirmed: ['a', 'b'], unconfirmed: ['c'] });
  });
});

describe('recent visible logical range', () => {
  it('returns null when there are no bars', () => {
    expect(recentVisibleLogicalRange(0)).toBeNull();
    expect(recentVisibleLogicalRange(-1)).toBeNull();
  });

  it('fits all bars when the series is shorter than the window, and keeps the right offset', () => {
    expect(recentVisibleLogicalRange(50, 90, 8)).toEqual({ from: 0, to: 57 });
    expect(recentVisibleLogicalRange(1, 90, 8)).toEqual({ from: 0, to: 8 });
  });

  it('shows the last 90 bars of a long daily series so recent prices fill the pane', () => {
    expect(recentVisibleLogicalRange(321, 90, 8)).toEqual({ from: 231, to: 328 });
    expect(recentVisibleLogicalRange(90, 90, 8)).toEqual({ from: 0, to: 97 });
    expect(recentVisibleLogicalRange(91, 90, 8)).toEqual({ from: 1, to: 98 });
  });
});
