import type { Mark } from '../engine/types.ts';
import type { Lang } from '../i18n.ts';

export type MarkNames = Record<Mark['kind'], string>;

const ZH: MarkNames = { buy1: '一买', buy2: '二买', buy3: '三买', sell1: '一卖', sell2: '二卖', sell3: '三卖' };
const EN: MarkNames = {
  buy1: '1st buy',
  buy2: '2nd buy',
  buy3: '3rd buy',
  sell1: '1st sell',
  sell2: '2nd sell',
  sell3: '3rd sell',
};

export function markNames(lang: Lang): MarkNames {
  return lang === 'zh' ? ZH : EN;
}

export function isBuyMark(kind: Mark['kind']): boolean {
  return kind.startsWith('buy');
}

function area(value: number): string {
  const abs = Math.abs(value);
  return abs >= 100 ? value.toFixed(0) : abs >= 1 ? value.toFixed(2) : value.toFixed(4);
}

/** One line for a first-class mark: which divergence, and the two MACD areas behind it. */
export function divergenceLine(mark: Mark, lang: Lang): string | null {
  const d = mark.divergence;
  if (!d) return null;
  if (lang === 'zh') {
    const basis = d.basis === 'trend' ? '趋势背驰' : '盘整背驰';
    return `${basis}：离开段 MACD 面积 ${area(d.leaveArea)}，小于进入段 ${area(d.enterArea)}`;
  }
  const basis = d.basis === 'trend' ? 'Trend divergence' : 'Range divergence';
  return `${basis}: leaving MACD area ${area(d.leaveArea)} is below entering ${area(d.enterArea)}`;
}
