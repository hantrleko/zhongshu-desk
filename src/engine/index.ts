export { analyze, assertSeries, SeriesError } from './analyze.ts';
export { BI_MIN_CENTER_DISTANCE, buildBi, canFormBi } from './bi.ts';
export { findFractals } from './fractal.ts';
export { findHubs } from './hub.ts';
export type { Swing } from './hub.ts';
export { mergeInclusion, rangesInclude, resolveDirection } from './inclusion.ts';
export { findFirstSecond, swingArea } from './divergence.ts';
export { findTrends, findUpgrades } from './trend.ts';
export { findThirdClass } from './marks.ts';
export { biMinDistance, DEFAULT_ENGINE_OPTIONS, resolveEngineOptions } from './options.ts';
export type { BiMode, EngineOptions } from './options.ts';
export { buildSegments, findSegmentEnd, firstThreeOverlap } from './segment.ts';
export type {
  Analysis,
  Bar,
  Bi,
  Direction,
  Fractal,
  Hub,
  HubLevel,
  HubStatus,
  Mark,
  MergedBar,
  Segment,
} from './types.ts';
