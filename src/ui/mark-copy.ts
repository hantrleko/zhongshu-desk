import type { Mark } from '../engine/types.ts';
import type { Lang } from '../i18n.ts';

export type MarkNames = Record<Mark['kind'], string>;

const ZH: MarkNames = {
  buy1: '一买', buy2: '二买', buy3: '三买', sell1: '一卖', sell2: '二卖', sell3: '三卖',
  buy1p: '盘背买', sell1p: '盘背卖', buy2s: '类二买', sell2s: '类二卖', buy3s: '类三买', sell3s: '类三卖',
};
const EN: MarkNames = {
  buy1: '1st buy',
  buy2: '2nd buy',
  buy3: '3rd buy',
  sell1: '1st sell',
  sell2: '2nd sell',
  sell3: '3rd sell',
  buy1p: 'Range buy',
  sell1p: 'Range sell',
  buy2s: 'Quasi 2nd buy',
  sell2s: 'Quasi 2nd sell',
  buy3s: 'Quasi 3rd buy',
  sell3s: 'Quasi 3rd sell',
};

export function markNames(lang: Lang): MarkNames {
  return lang === 'zh' ? ZH : EN;
}

export function isBuyMark(kind: Mark['kind']): boolean {
  return kind.startsWith('buy');
}

function area(value: number): string {
  const abs = Math.abs(value);
  return abs >= 100 ? value.toFixed(0) : abs >= 1 ? value.toFixed(2) : abs >= 0.01 ? value.toFixed(4) : value.toExponential(2);
}

const FORCE_ZH = { area: 'MACD 面积', peak: 'MACD 柱峰值', slope: '斜率', volume: '成交量' } as const;
const FORCE_EN = { area: 'MACD area', peak: 'MACD peak', slope: 'slope', volume: 'volume' } as const;

/** One line for a first-class mark: which divergence, and the two force readings behind it. */
export function divergenceLine(mark: Mark, lang: Lang): string | null {
  const d = mark.divergence;
  if (!d) return null;
  if (lang === 'zh') {
    const basis = d.basis === 'trend' ? '趋势背驰' : '盘整背驰';
    return `${basis}：离开段 ${FORCE_ZH[d.metric]} ${area(d.leaveArea)}，小于进入段 ${area(d.enterArea)}`;
  }
  const basis = d.basis === 'trend' ? 'Trend divergence' : 'Range divergence';
  return `${basis}: leaving ${FORCE_EN[d.metric]} ${area(d.leaveArea)} is below entering ${area(d.enterArea)}`;
}
