import { buildBi } from './bi.ts';
import { findFirstSecond } from './divergence.ts';
import { findFractals } from './fractal.ts';
import { findHubs } from './hub.ts';
import { mergeInclusion } from './inclusion.ts';
import { findThirdClass } from './marks.ts';
import { resolveEngineOptions, type EngineOptions } from './options.ts';
import { buildSegments } from './segment.ts';
import { findNineUpgrades, findTrends, findUpgrades } from './trend.ts';
import type { Analysis, Bar, Bi, Hub, HubLevel, HubUpgrade, Mark, Segment, TrendType } from './types.ts';

export class SeriesError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SeriesError';
  }
}

export function assertSeries(bars: readonly Bar[]): void {
  for (let i = 0; i < bars.length; i += 1) {
    const bar = bars[i];
    if (
      !Number.isFinite(bar.time) ||
      !Number.isFinite(bar.open) ||
      !Number.isFinite(bar.high) ||
      !Number.isFinite(bar.low) ||
      !Number.isFinite(bar.close)
    ) {
      throw new SeriesError(`Bar ${i} has a non-finite value.`);
    }
    if (bar.high < bar.low) throw new SeriesError(`Bar ${i} has high below low.`);
    if (bar.open > bar.high || bar.open < bar.low || bar.close > bar.high || bar.close < bar.low) {
      throw new SeriesError(`Bar ${i} has open or close outside the high-low range.`);
    }
    if (i > 0 && bar.time <= bars[i - 1].time) throw new SeriesError(`Bar ${i} does not move forward in time.`);
  }
}

function byTime(marks: Mark[]): Mark[] {
  return marks.sort((a, b) => a.time - b.time);
}

interface LevelView {
  hubs: Hub[];
  marks: Mark[];
  upgrades: HubUpgrade[];
  trends: TrendType[];
}

function buildLevel(swings: readonly (Bi | Segment)[], level: HubLevel, bars: readonly Bar[], options: EngineOptions): LevelView {
  const hubs = findHubs(swings, level);
  const marks = byTime([...findFirstSecond(swings, hubs, level, bars, options), ...findThirdClass(swings, hubs, level, options)]);
  const expansions = findUpgrades(hubs, level);
  const upgrades = options.hubNineUpgrade
    ? [...expansions, ...findNineUpgrades(hubs, expansions, level)].sort((a, b) => a.startTime - b.startTime)
    : expansions;
  return { hubs, marks, upgrades, trends: findTrends(hubs, upgrades, marks, level) };
}

/**
 * One recursion up (线段的线段): finished segments are read as strokes and run through the same
 * feature-sequence rule. `biIds` then holds segment ids, and `startBi` / `endBi` index segments.
 */
export function buildSuperSegments(segments: readonly Segment[], options: EngineOptions): Segment[] {
  const strokes: Bi[] = segments.map((segment, index) => ({
    id: segment.id,
    direction: segment.direction,
    startIndex: index,
    endIndex: index,
    startTime: segment.startTime,
    endTime: segment.endTime,
    startPrice: segment.startPrice,
    endPrice: segment.endPrice,
    high: segment.high,
    low: segment.low,
  }));
  return buildSegments(strokes, options).map((item) => ({ ...item, id: item.id.replace(/^[a-z]+/i, 'super') }));
}

/** Run the whole desk engine. An empty series is valid and simply has no hub. */
export function analyze(bars: readonly Bar[], partial?: Partial<EngineOptions>): Analysis {
  assertSeries(bars);
  const options = resolveEngineOptions(partial);
  const merged = mergeInclusion(bars);
  const fractals = findFractals(merged);
  const bi = buildBi(fractals, merged, options, bars);
  const segments = buildSegments(bi, options);
  const superSegments = buildSuperSegments(segments, options);
  const levels = {
    bi: buildLevel(bi, 'bi', bars, options),
    segment: buildLevel(segments, 'segment', bars, options),
    super: buildLevel(superSegments, 'super', bars, options),
  };
  return {
    merged,
    fractals,
    bi,
    segments,
    biHubs: levels.bi.hubs,
    segmentHubs: levels.segment.hubs,
    biMarks: levels.bi.marks,
    segmentMarks: levels.segment.marks,
    biUpgrades: levels.bi.upgrades,
    segmentUpgrades: levels.segment.upgrades,
    biTrends: levels.bi.trends,
    segmentTrends: levels.segment.trends,
    superSegments,
    superHubs: levels.super.hubs,
    superMarks: levels.super.marks,
    superUpgrades: levels.super.upgrades,
    superTrends: levels.super.trends,
  };
}

/** The swings, hubs, marks, expansions and trends of one level, picked out of an analysis. */
export function levelView(analysis: Analysis, level: HubLevel): LevelView & { swings: readonly (Bi | Segment)[] } {
  if (level === 'bi') {
    return { swings: analysis.bi, hubs: analysis.biHubs, marks: analysis.biMarks, upgrades: analysis.biUpgrades, trends: analysis.biTrends };
  }
  if (level === 'segment') {
    return {
      swings: analysis.segments,
      hubs: analysis.segmentHubs,
      marks: analysis.segmentMarks,
      upgrades: analysis.segmentUpgrades,
      trends: analysis.segmentTrends,
    };
  }
  return {
    swings: analysis.superSegments,
    hubs: analysis.superHubs,
    marks: analysis.superMarks,
    upgrades: analysis.superUpgrades,
    trends: analysis.superTrends,
  };
}
