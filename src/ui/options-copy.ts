import { resolveEngineOptions, type EngineOptions } from '../engine/options.ts';
import type { Lang } from '../i18n.ts';

export const ENGINE_STORAGE_KEY = 'zhongshu-desk:engine';

export function optionsCopy(lang: Lang): {
  group: string;
  biOld: string;
  biNew: string;
  biModeTip: string;
  strictEnd: string;
  strictEndTip: string;
  segOverlap: string;
  segOverlapTip: string;
} {
  if (lang === 'zh') {
    return {
      group: '结构口径',
      biOld: '老笔',
      biNew: '新笔',
      biModeTip: '老笔：顶底分型中心至少隔 4 根合并 K 线。新笔：至少隔 3 根，且两个中心之间至少有 3 根原始 K 线。',
      strictEnd: '笔端点严格极值',
      strictEndTip: '打开后，笔的终点必须是整段区间的最高或最低，不再使用放宽的恢复规则。',
      segOverlap: '线段须三笔重叠',
      segOverlapTip: '打开后，线段的前三笔必须有共同的价格重叠才成立。',
    };
  }
  return {
    group: 'Structure rules',
    biOld: 'Old stroke',
    biNew: 'New stroke',
    biModeTip: 'Old: fractal centers at least 4 merged bars apart. New: at least 3 apart with 3 raw bars between the centers.',
    strictEnd: 'Strict stroke ends',
    strictEndTip: 'A stroke end must be the high or low of its whole span; the relaxed recovery rule is off.',
    segOverlap: 'Segment needs overlap',
    segOverlapTip: 'A segment opens only when its first three strokes share a price range.',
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
