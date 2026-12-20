import { analyze } from '../engine/analyze.ts';
import type { EngineOptions } from '../engine/options.ts';
import type { Bar } from '../engine/types.ts';
import type { Timeframe } from '../data/resample.ts';
import type { Lang } from '../i18n.ts';

const HIGHER: Record<Timeframe, Timeframe | null> = {
  '5m': '30m',
  '15m': '1h',
  '30m': 'D',
  '1h': 'D',
  D: 'W',
  W: null,
};

/** The timeframe whose hubs are overlaid on a chart of `timeframe`. Weekly has none. */
export function higherTimeframe(timeframe: Timeframe): Timeframe | null {
  return HIGHER[timeframe];
}

export interface HigherBand {
  id: string;
  startTime: number;
  endTime: number;
  high: number;
  low: number;
}

/**
 * Stroke hubs of the higher timeframe, placed on the lower chart's own bar times.
 * A higher bar is stamped at its start, so a hub ends just before the higher bar that follows
 * its last one. Hubs that fall outside the shown bars are dropped; a partial one is clipped.
 */
export function higherBands(
  higherBars: readonly Bar[],
  shownBars: readonly Pick<Bar, 'time'>[],
  options?: Partial<EngineOptions>,
): HigherBand[] {
  if (higherBars.length === 0 || shownBars.length === 0) return [];
  let hubs;
  try {
    hubs = analyze(higherBars, options).biHubs;
  } catch {
    return [];
  }
  const bands: HigherBand[] = [];
  for (const hub of hubs) {
    const following = higherBars.find((bar) => bar.time > hub.endTime);
    const until = following ? following.time : Infinity;
    let first = -1;
    let last = -1;
    for (let i = 0; i < shownBars.length; i += 1) {
      const time = shownBars[i].time;
      if (time < hub.startTime) continue;
      if (time >= until) break;
      if (first < 0) first = i;
      last = i;
    }
    if (first < 0 || last <= first) continue;
    bands.push({ id: hub.id, startTime: shownBars[first].time, endTime: shownBars[last].time, high: hub.zg, low: hub.zd });
  }
  return bands;
}

const NAMES: Record<Lang, Record<Timeframe, string>> = {
  zh: { '5m': '5 分钟', '15m': '15 分钟', '30m': '30 分钟', '1h': '60 分钟', D: '日线', W: '周线' },
  en: { '5m': '5m', '15m': '15m', '30m': '30m', '1h': '1h', D: 'Daily', W: 'Weekly' },
};

export function nestedCopy(lang: Lang, higher: Timeframe, lower: Timeframe): {
  title: string;
  empty: string;
  linked: string;
  linkedTip: string;
  paneTitle: string;
  confirmed: string;
  waiting: string;
} {
  const up = NAMES[lang][higher];
  const down = NAMES[lang][lower];
  if (lang === 'zh') {
    return {
      title: `区间套 · ${up}背驰段内看${down}`,
      empty: `${up}笔级别目前没有背驰点。`,
      linked: '联动',
      linkedTip: `在下方并排显示${up}图，十字线联动（L）`,
      paneTitle: `${up} · 笔中枢与买卖点`,
      confirmed: `${down}同向背驰已出现`,
      waiting: `${down}尚未出现同向背驰`,
    };
  }
  return {
    title: `Nested intervals · ${down} inside ${up} divergence`,
    empty: `No divergence point on ${up} strokes yet.`,
    linked: 'Linked',
    linkedTip: `Show the ${up} chart below with a linked crosshair (L)`,
    paneTitle: `${up} · stroke hubs and marks`,
    confirmed: `${down} divergence on the same side is in`,
    waiting: `no ${down} divergence on the same side yet`,
  };
}

export function higherCopy(lang: Lang, higher: Timeframe | null): { chip: string; tip: string; frame: string } {
  const name = higher ? NAMES[lang][higher] : '';
  if (lang === 'zh') {
    return {
      chip: '大级别',
      tip: higher ? `把${name}的笔中枢叠画到当前图上，用于区间套。` : '周线图没有更大的级别可叠画。',
      frame: `${name}中枢`,
    };
  }
  return {
    chip: 'Higher level',
    tip: higher ? `Overlay ${name} stroke hubs on this chart for nested-interval reading.` : 'A weekly chart has no higher level to overlay.',
    frame: `${name} hub`,
  };
}
