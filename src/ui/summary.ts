import { levelView } from '../engine/analyze.ts';
import { ENGINE_FLAGS, type EngineOptions } from '../engine/options.ts';
import type { Analysis, Bar, HubLevel } from '../engine/types.ts';
import { formatDayNowrap, formatDayRange, formatPrice } from '../format.ts';
import type { Lang } from '../i18n.ts';
import { divergenceLine, markNames } from './mark-copy.ts';
import { optionsCopy } from './options-copy.ts';
import { trendLine, upgradeLine } from './trend-copy.ts';

export interface SummaryInput {
  symbol: string;
  timeframe: string;
  level: HubLevel;
  bars: readonly Bar[];
  analysis: Analysis;
  options: EngineOptions;
}

const LEVEL = {
  zh: { bi: '笔中枢', segment: '线段中枢', super: '高级段中枢' },
  en: { bi: 'stroke hubs', segment: 'segment hubs', super: 'higher-segment hubs' },
} as const;

/** The current structure as plain text, for notes or for pasting into a chat. States, not advice. */
export function structureSummary(input: SummaryInput, lang: Lang): string {
  const zh = lang === 'zh';
  const { analysis, bars, level, options } = input;
  const view = levelView(analysis, level);
  const last = bars[bars.length - 1];
  const lines: string[] = [];
  const rules = optionsCopy(lang);
  const ruleNames = [
    options.biMode === 'new' ? rules.biNew : rules.biOld,
    rules.force[options.forceMetric],
    ...ENGINE_FLAGS.filter(({ key }) => options[key]).map(({ key }) => rules.flags[key].label),
  ];
  lines.push(zh ? `${input.symbol} · ${input.timeframe} · ${LEVEL.zh[level]}` : `${input.symbol} · ${input.timeframe} · ${LEVEL.en[level]}`);
  if (!last) {
    lines.push(zh ? '没有 K 线。' : 'No bars.');
    return lines.join('\n');
  }
  lines.push(
    zh
      ? `数据：${bars.length} 根 K 线，${formatDayRange(bars[0].time, last.time)}，末根收盘 ${formatPrice(last.close)}`
      : `Data: ${bars.length} bars, ${formatDayRange(bars[0].time, last.time)}, last close ${formatPrice(last.close)}`,
  );
  lines.push(`${zh ? '口径' : 'Rules'}: ${ruleNames.join(zh ? '、' : ', ')}`);
  lines.push(
    zh
      ? `结构：${analysis.bi.length} 笔，${analysis.segments.length} 段，${analysis.superSegments.length} 高级段，本级 ${view.hubs.length} 个中枢`
      : `Structure: ${analysis.bi.length} strokes, ${analysis.segments.length} segments, ${analysis.superSegments.length} higher segments, ${view.hubs.length} hubs at this level`,
  );
  const stroke = analysis.bi[analysis.bi.length - 1];
  const segment = analysis.segments[analysis.segments.length - 1];
  const dir = (direction: 'up' | 'down'): string => (zh ? (direction === 'up' ? '向上' : '向下') : direction);
  if (stroke) lines.push(zh ? `末笔：${dir(stroke.direction)}，未确认` : `Last stroke: ${dir(stroke.direction)}, provisional`);
  if (segment) {
    lines.push(
      zh
        ? `末段：${dir(segment.direction)}，${segment.finished ? '已确认' : '未确认'}`
        : `Last segment: ${dir(segment.direction)}, ${segment.finished ? 'confirmed' : 'provisional'}`,
    );
  }
  const trend = view.trends[view.trends.length - 1];
  if (trend) lines.push(`${zh ? '走势类型' : 'Trend type'}: ${trendLine(trend, lang)}（${formatDayRange(trend.startTime, trend.endTime)}）`);
  const hub = view.hubs[view.hubs.length - 1];
  if (hub) {
    const place = last.close > hub.zg ? (zh ? '上方' : 'above') : last.close < hub.zd ? (zh ? '下方' : 'below') : zh ? '内部' : 'inside';
    lines.push(
      zh
        ? `最近中枢：ZG ${formatPrice(hub.zg)} / ZD ${formatPrice(hub.zd)}，GG ${formatPrice(hub.gg)} / DD ${formatPrice(hub.dd)}，${hub.memberIds.length} 个成员，${formatDayRange(hub.startTime, hub.endTime)}；末根收盘在中枢${place}`
        : `Latest hub: ZG ${formatPrice(hub.zg)} / ZD ${formatPrice(hub.zd)}, GG ${formatPrice(hub.gg)} / DD ${formatPrice(hub.dd)}, ${hub.memberIds.length} members, ${formatDayRange(hub.startTime, hub.endTime)}; last close is ${place} it`,
    );
  } else {
    lines.push(zh ? '最近中枢：本级还没有中枢' : 'Latest hub: none at this level yet');
  }
  for (const upgrade of view.upgrades.slice(-2)) lines.push(`${zh ? '高一级中枢' : 'Higher-level hub'}: ${upgradeLine(upgrade, formatPrice, lang)}`);
  const names = markNames(lang);
  const marks = view.marks.slice(-5);
  lines.push(zh ? `最近买卖点（${marks.length}）：` : `Recent marks (${marks.length}):`);
  for (const mark of marks) {
    const detail = divergenceLine(mark, lang);
    const state = mark.pending ? (zh ? '待确认' : 'pending') : zh ? '已确认' : 'confirmed';
    lines.push(`- ${formatDayNowrap(mark.time)} ${names[mark.kind]} ${formatPrice(mark.price)} ${state}${detail ? `；${detail}` : ''}`);
  }
  lines.push(zh ? '说明：以上是按所列口径算出的结构状态，不是买卖建议。' : 'Note: these are structure states under the listed rules, not advice.');
  return lines.join('\n');
}
