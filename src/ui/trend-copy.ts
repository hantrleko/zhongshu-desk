import type { HubUpgrade, TrendType } from '../engine/types.ts';
import type { Lang } from '../i18n.ts';

export function trendCopy(lang: Lang): { title: string; empty: string; upgradeTag: string; upgradeFrame: string } {
  return lang === 'zh'
    ? { title: '走势类型', empty: '还没有中枢，无法判定走势类型。', upgradeTag: '扩展中枢', upgradeFrame: '扩展' }
    : { title: 'Trend types', empty: 'No hub yet, so no trend type.', upgradeTag: 'Expanded hub', upgradeFrame: 'Expanded' };
}

export function trendKindName(kind: TrendType['kind'], lang: Lang): string {
  if (lang === 'zh') return kind === 'up' ? '上涨' : kind === 'down' ? '下跌' : '盘整';
  return kind === 'up' ? 'Uptrend' : kind === 'down' ? 'Downtrend' : 'Consolidation';
}

export function trendStateName(state: TrendType['state'], lang: Lang): string {
  if (lang === 'zh') return state === 'done' ? '已完成' : state === 'diverged' ? '已出现背驰，可能完成' : '未完成';
  return state === 'done' ? 'finished' : state === 'diverged' ? 'divergence seen, may be finished' : 'unfinished';
}

export function trendLine(trend: TrendType, lang: Lang): string {
  const kind = trendKindName(trend.kind, lang);
  const state = trendStateName(trend.state, lang);
  if (lang === 'zh') return `${kind} · ${trend.hubCount}\u00a0个中枢 · ${state}`;
  return `${kind} · ${trend.hubCount}\u00a0${trend.hubCount === 1 ? 'hub' : 'hubs'} · ${state}`;
}

export function upgradeLine(upgrade: HubUpgrade, price: (value: number) => string, lang: Lang): string {
  const band = `${price(upgrade.low)}–${price(upgrade.high)}`;
  if (upgrade.cause === 'nine') {
    return lang === 'zh' ? `延伸到九段以上，升级为高一级中枢 ${band}` : `Extended to nine swings or more; upgraded to a higher-level hub ${band}`;
  }
  return lang === 'zh'
    ? `与相邻中枢波动区间重叠，扩展为高一级中枢 ${band}（${upgrade.hubIds.length}\u00a0个中枢）`
    : `Fluctuation ranges overlap; expanded into a higher-level hub ${band} (${upgrade.hubIds.length}\u00a0hubs)`;
}
