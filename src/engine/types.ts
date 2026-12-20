export type Direction = 'up' | 'down';

/** One raw OHLC bar. `time` is Unix seconds and must increase. */
export interface Bar {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  /** Present only when the feed supplied it. The engine ignores this field. */
  volume?: number;
}

/**
 * A bar after inclusion (包含). Several raw bars may have been folded in.
 * `direction` is the relationship to the previous surviving merged bar.
 */
export interface MergedBar {
  time: number;
  endTime: number;
  open: number;
  high: number;
  low: number;
  close: number;
  startIndex: number;
  endIndex: number;
  direction: Direction | 'flat';
  rawCount: number;
}

export interface Fractal {
  type: 'top' | 'bottom';
  /** Index into the merged-bar array. */
  index: number;
  time: number;
  endTime: number;
  high: number;
  low: number;
  /** Top: high. Bottom: low. */
  extreme: number;
}

export interface Bi {
  id: string;
  direction: Direction;
  startIndex: number;
  endIndex: number;
  startTime: number;
  endTime: number;
  startPrice: number;
  endPrice: number;
  high: number;
  low: number;
}

export interface Segment {
  id: string;
  direction: Direction;
  startBi: number;
  endBi: number;
  startTime: number;
  endTime: number;
  startPrice: number;
  endPrice: number;
  /** Union of member strokes, not only the two endpoints. */
  high: number;
  low: number;
  /** False when the series ended before a feature-sequence fractal. */
  finished: boolean;
  biIds: string[];
}

/** `super` is one recursion up: segments built from segments (线段的线段). */
export type HubLevel = 'bi' | 'segment' | 'super';

export const HUB_LEVELS: readonly HubLevel[] = ['bi', 'segment', 'super'];
export type HubStatus = 'active' | 'left-up' | 'left-down';

export interface Hub {
  id: string;
  level: HubLevel;
  startTime: number;
  endTime: number;
  /** Index of the first member swing in that level's array. */
  startSwing: number;
  /** Index of the last member swing, inclusive. */
  endSwing: number;
  /** Fixed by the first three swings. */
  zg: number;
  zd: number;
  /** Highest high and lowest low across every member. */
  gg: number;
  dd: number;
  memberIds: string[];
  status: HubStatus;
  /** More than the three core swings. */
  extended: boolean;
  /** Direction of the first member swing. */
  enterDirection: Direction;
  leaveDirection: Direction | 'none';
}

/**
 * `1p` is a one-hub (盘整背驰) divergence when first-class points are reserved for trends.
 * `2s` and `3s` are the quasi second and third class points.
 */
export type MarkKind =
  | 'buy1' | 'sell1' | 'buy2' | 'sell2' | 'buy3' | 'sell3'
  | 'buy1p' | 'sell1p' | 'buy2s' | 'sell2s' | 'buy3s' | 'sell3s';

export const MARK_KINDS: readonly MarkKind[] = [
  'buy1', 'buy1p', 'buy2', 'buy2s', 'buy3', 'buy3s',
  'sell1', 'sell1p', 'sell2', 'sell2s', 'sell3', 'sell3s',
];

/** A quiet structural label. Not a trade signal. */
export interface Mark {
  kind: MarkKind;
  time: number;
  price: number;
  hubId: string;
  level: HubLevel;
  /** True when the swing carrying the label is still the unconfirmed tail. */
  pending: boolean;
  /** First-class marks only: the MACD area comparison that produced the label. */
  divergence?: Divergence;
}

export interface Divergence {
  /** `trend`: the previous hub was left the same way and does not overlap. Otherwise `range`. */
  basis: 'trend' | 'range';
  enterId: string;
  leaveId: string;
  /** Force of the two swings under `metric`; the names date from when area was the only measure. */
  enterArea: number;
  leaveArea: number;
  metric: 'area' | 'peak' | 'slope' | 'volume';
}

/**
 * A higher-level hub. `expand` merges same-level hubs whose [DD, GG] ranges overlap;
 * `nine` is a single hub that extended to nine swings or more.
 */
export interface HubUpgrade {
  id: string;
  cause: 'expand' | 'nine';
  level: HubLevel;
  hubIds: string[];
  startTime: number;
  endTime: number;
  /** Shared part of the members' fluctuation ranges. */
  high: number;
  low: number;
  /** Union of the members' fluctuation ranges. */
  gg: number;
  dd: number;
}

/** 走势类型 at one level. `range` is a consolidation around a single hub or expansion. */
export interface TrendType {
  id: string;
  level: HubLevel;
  kind: 'up' | 'down' | 'range';
  hubIds: string[];
  /** Hubs after expansion merges: 1 for a consolidation, 2 or more for a trend. */
  hubCount: number;
  startTime: number;
  endTime: number;
  state: 'done' | 'diverged' | 'open';
}

export interface Analysis {
  merged: MergedBar[];
  fractals: Fractal[];
  bi: Bi[];
  segments: Segment[];
  biHubs: Hub[];
  segmentHubs: Hub[];
  biMarks: Mark[];
  segmentMarks: Mark[];
  biUpgrades: HubUpgrade[];
  segmentUpgrades: HubUpgrade[];
  biTrends: TrendType[];
  segmentTrends: TrendType[];
  /** Segments built from segments, with their own hubs, marks and trends. */
  superSegments: Segment[];
  superHubs: Hub[];
  superMarks: Mark[];
  superUpgrades: HubUpgrade[];
  superTrends: TrendType[];
}
