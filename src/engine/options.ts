/**
 * Reading choices that differ between Chan schools. Defaults keep the desk's
 * published behaviour; every switch is applied before any structure is built.
 */
export type BiMode = 'old' | 'new';

/** What "force" means when an entering swing is compared with a leaving swing. */
export type ForceMetric = 'area' | 'peak' | 'slope' | 'volume';

export const FORCE_METRICS: readonly ForceMetric[] = ['area', 'peak', 'slope', 'volume'];

export interface EngineFlags {
  /** When true a stroke end must be the extreme of its whole span; the relaxed recovery rule is off. */
  biStrictEnd: boolean;
  /** When true a segment may only open on three strokes that share a price overlap. */
  segmentRequireOverlap: boolean;
  /** New-stroke mode only: a price gap between two raw bars counts as one more bar between the fractal centers. */
  biGapAsBar: boolean;
  /** Divergence needs the leaving force below 0.9 of the entering force, not merely below it. */
  divergenceTight: boolean;
  /** Divergence needs DIF to come back to the zero axis while price is inside the hub. */
  divergenceZeroPull: boolean;
  /** A first-class point needs a trend (two hubs). A one-hub divergence is labelled 盘整背驰 instead. */
  firstNeedsTrend: boolean;
  /** A second-class point may give back at most 0.618 of the rebound from the first-class point. */
  secondRetraceLimit: boolean;
  /** Also label quasi second-class and quasi third-class points. */
  quasiMarks: boolean;
  /** A hub that extends to nine swings is reported as one level higher. */
  hubNineUpgrade: boolean;
}

export interface EngineOptions extends EngineFlags {
  /**
   * `old`: fractal centers at least 4 merged bars apart (one free bar between
   * the two fractals). `new`: centers at least 3 merged bars apart and at
   * least 3 raw bars strictly between the two center bars.
   */
  biMode: BiMode;
  forceMetric: ForceMetric;
}

/** Every on/off rule with its share-link token, in the order the settings show them. */
export const ENGINE_FLAGS: ReadonlyArray<{ key: keyof EngineFlags; token: string }> = [
  { key: 'biStrictEnd', token: 'strict' },
  { key: 'biGapAsBar', token: 'gap' },
  { key: 'segmentRequireOverlap', token: 'overlap' },
  { key: 'hubNineUpgrade', token: 'nine' },
  { key: 'divergenceTight', token: 'tight' },
  { key: 'divergenceZeroPull', token: 'zero' },
  { key: 'firstNeedsTrend', token: 'trend2' },
  { key: 'secondRetraceLimit', token: 'fib' },
  { key: 'quasiMarks', token: 'quasi' },
];

export const DIVERGENCE_TIGHT_RATIO = 0.9;
export const SECOND_RETRACE_LIMIT = 0.618;
export const ZERO_PULL_RATIO = 0.25;
export const NINE_SWINGS = 9;

export const DEFAULT_ENGINE_OPTIONS: EngineOptions = {
  biMode: 'old',
  forceMetric: 'area',
  biStrictEnd: false,
  segmentRequireOverlap: false,
  biGapAsBar: false,
  divergenceTight: false,
  divergenceZeroPull: false,
  firstNeedsTrend: false,
  secondRetraceLimit: false,
  quasiMarks: false,
  hubNineUpgrade: false,
};

export function resolveEngineOptions(partial?: Partial<EngineOptions>): EngineOptions {
  const out: EngineOptions = { ...DEFAULT_ENGINE_OPTIONS };
  if (partial?.biMode === 'new') out.biMode = 'new';
  if (partial?.forceMetric && FORCE_METRICS.includes(partial.forceMetric)) out.forceMetric = partial.forceMetric;
  for (const { key } of ENGINE_FLAGS) out[key] = partial?.[key] === true;
  return out;
}

/** Minimum center-to-center distance on merged bars for a mode. */
export function biMinDistance(mode: BiMode): number {
  return mode === 'new' ? 3 : 4;
}
