import { resolveEngineOptions, type EngineFlags, type EngineOptions, type ForceMetric } from '../engine/options.ts';
import type { Lang } from '../i18n.ts';

export const ENGINE_STORAGE_KEY = 'zhongshu-desk:engine';

type FlagCopy = Record<keyof EngineFlags, { label: string; tip: string }>;

/** Flags that change how strokes, segments and hubs are built; the rest change divergence and marks. */
export const STRUCTURE_FLAGS: ReadonlyArray<keyof EngineFlags> = ['biStrictEnd', 'biGapAsBar', 'segmentRequireOverlap', 'hubNineUpgrade'];

export function optionsCopy(lang: Lang): {
  group: string;
  marksGroup: string;
  biOld: string;
  biNew: string;
  biModeTip: string;
  force: Record<ForceMetric, string>;
  forceTip: string;
  flags: FlagCopy;
} {
  if (lang === 'zh') {
    return {
      group: '结构口径',
      marksGroup: '背驰与买卖点',
      biOld: '老笔',
      biNew: '新笔',
      biModeTip: '老笔：顶底分型中心至少隔 4 根合并 K 线。新笔：至少隔 3 根，且两个中心之间至少有 3 根原始 K 线。',
      force: { area: 'MACD 面积', peak: '柱峰值', slope: '斜率', volume: '成交量' },
      forceTip: '比较进入段和离开段力度时用哪种量。没有成交量的数据选“成交量”不会出背驰。',
      flags: {
        biStrictEnd: { label: '笔端点严格极值', tip: '打开后，笔的终点必须是整段区间的最高或最低，不再使用放宽的恢复规则（即不允许次高、次低成笔）。' },
        biGapAsBar: { label: '缺口算一根 K 线', tip: '只对新笔有效：两个分型中心之间，相邻原始 K 线出现跳空缺口时多算一根。' },
        segmentRequireOverlap: { label: '线段须三笔重叠', tip: '打开后，线段的前三笔必须有共同的价格重叠才成立。' },
        hubNineUpgrade: { label: '九段升级', tip: '中枢延伸到九段及以上时，标为高一级别的中枢。' },
        divergenceTight: { label: '背驰比例 0.9', tip: '离开段力度须小于进入段的 0.9 倍才算背驰，默认只要求小于。' },
        divergenceZeroPull: { label: '须回拉零轴', tip: '进入段和离开段之间，DIF 须穿过零轴，或回到进入段 DIF 峰值的四分之一以内。' },
        firstNeedsTrend: { label: '一买须两个中枢', tip: '只有趋势背驰（两个同向中枢）标一买一卖；单个中枢的盘整背驰改标“盘背买 / 盘背卖”。' },
        secondRetraceLimit: { label: '二买回撤 ≤ 0.618', tip: '二买、二卖相对一类买卖点后的反弹，回撤不得超过 0.618。' },
        quasiMarks: { label: '类二 / 类三', tip: '二买之后仍守住一买且与二买重叠的回踩标类二买（最多两个）；三买之后先创新高、再回踩且低点高于三买的，标类三买。卖点对称。' },
      },
    };
  }
  return {
    group: 'Structure rules',
    marksGroup: 'Divergence and marks',
    biOld: 'Old stroke',
    biNew: 'New stroke',
    biModeTip: 'Old: fractal centers at least 4 merged bars apart. New: at least 3 apart with 3 raw bars between the centers.',
    force: { area: 'MACD area', peak: 'Peak', slope: 'Slope', volume: 'Volume' },
    forceTip: 'The measure used to compare the entering and the leaving swing. Volume gives no divergence on data without volume.',
    flags: {
      biStrictEnd: { label: 'Strict stroke ends', tip: 'A stroke end must be the high or low of its whole span; the relaxed recovery rule is off.' },
      biGapAsBar: { label: 'Gap counts as a bar', tip: 'New stroke only: a price gap between two raw bars adds one to the bars between the fractal centers.' },
      segmentRequireOverlap: { label: 'Segment needs overlap', tip: 'A segment opens only when its first three strokes share a price range.' },
      hubNineUpgrade: { label: 'Nine-swing upgrade', tip: 'A hub that extends to nine swings or more is reported one level higher.' },
      divergenceTight: { label: 'Ratio 0.9', tip: 'The leaving force must be below 0.9 of the entering force, not merely below it.' },
      divergenceZeroPull: { label: 'Zero-axis pull', tip: 'Between the two swings DIF must cross zero or return to within a quarter of the entering peak.' },
      firstNeedsTrend: { label: '1st needs two hubs', tip: 'Only a trend divergence is a first-class point; a one-hub divergence is labelled a range buy or sell.' },
      secondRetraceLimit: { label: '2nd retrace ≤ 0.618', tip: 'A second-class point may give back at most 0.618 of the rebound from the first-class point.' },
      quasiMarks: { label: 'Quasi 2nd / 3rd', tip: 'Label later retests that still hold the first-class extreme, and a second pullback that follows a new extreme and holds beyond the third-class point.' },
    },
  };
}

export function parseStoredOptions(raw: string | null | undefined): EngineOptions {
  if (!raw) return resolveEngineOptions();
  try {
    const value: unknown = JSON.parse(raw);
    return resolveEngineOptions(typeof value === 'object' && value !== null ? (value as Partial<EngineOptions>) : undefined);
  } catch {
    return resolveEngineOptions();
  }
}
