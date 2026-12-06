import { buildBi } from './bi.ts';
import { findFirstSecond } from './divergence.ts';
import { findFractals } from './fractal.ts';
import { findHubs } from './hub.ts';
import { mergeInclusion } from './inclusion.ts';
import { findThirdClass } from './marks.ts';
import { resolveEngineOptions, type EngineOptions } from './options.ts';
import { buildSegments } from './segment.ts';
import { findTrends, findUpgrades } from './trend.ts';
import type { Analysis, Bar, Mark } from './types.ts';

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

/** Run the whole desk engine. An empty series is valid and simply has no hub. */
export function analyze(bars: readonly Bar[], partial?: Partial<EngineOptions>): Analysis {
  assertSeries(bars);
  const options = resolveEngineOptions(partial);
  const merged = mergeInclusion(bars);
  const fractals = findFractals(merged);
  const bi = buildBi(fractals, merged, options);
  const segments = buildSegments(bi, options);
  const biHubs = findHubs(bi, 'bi');
  const segmentHubs = findHubs(segments, 'segment');
  const biMarks = byTime([...findFirstSecond(bi, biHubs, 'bi', bars, options), ...findThirdClass(bi, biHubs, 'bi', options)]);
  const segmentMarks = byTime([
    ...findFirstSecond(segments, segmentHubs, 'segment', bars, options),
    ...findThirdClass(segments, segmentHubs, 'segment', options),
  ]);
  const biUpgrades = findUpgrades(biHubs, 'bi');
  const segmentUpgrades = findUpgrades(segmentHubs, 'segment');
  return {
    merged,
    fractals,
    bi,
    segments,
    biHubs,
    segmentHubs,
    biMarks,
    segmentMarks,
    biUpgrades,
    segmentUpgrades,
    biTrends: findTrends(biHubs, biUpgrades, biMarks, 'bi'),
    segmentTrends: findTrends(segmentHubs, segmentUpgrades, segmentMarks, 'segment'),
  };
}
