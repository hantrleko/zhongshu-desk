/**
 * Reading choices that differ between Chan schools. Defaults keep the desk's
 * published behaviour; every switch is applied before any structure is built.
 */
export type BiMode = 'old' | 'new';

export interface EngineOptions {
  /**
   * `old`: fractal centers at least 4 merged bars apart (one free bar between
   * the two fractals). `new`: centers at least 3 merged bars apart and at
   * least 3 raw bars strictly between the two center bars.
   */
  biMode: BiMode;
  /** When true a stroke end must be the extreme of its whole span; the relaxed recovery rule is off. */
  biStrictEnd: boolean;
  /** When true a segment may only open on three strokes that share a price overlap. */
  segmentRequireOverlap: boolean;
}

export const DEFAULT_ENGINE_OPTIONS: EngineOptions = {
  biMode: 'old',
  biStrictEnd: false,
  segmentRequireOverlap: false,
};

export function resolveEngineOptions(partial?: Partial<EngineOptions>): EngineOptions {
  return {
    biMode: partial?.biMode === 'new' ? 'new' : 'old',
    biStrictEnd: partial?.biStrictEnd === true,
    segmentRequireOverlap: partial?.segmentRequireOverlap === true,
  };
}

/** Minimum center-to-center distance on merged bars for a mode. */
export function biMinDistance(mode: BiMode): number {
  return mode === 'new' ? 3 : 4;
}
