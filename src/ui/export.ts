import type { EngineOptions } from '../engine/options.ts';
import type { Analysis } from '../engine/types.ts';

export interface ExportMeta {
  symbol: string;
  timeframe: string;
  source: string;
  bars: number;
  firstBar?: number;
  lastBar?: number;
  options: EngineOptions;
}

/** Everything the engine produced, as plain JSON. Times are Unix seconds. */
export function exportJson(analysis: Analysis, meta: ExportMeta): string {
  return JSON.stringify(
    {
      meta,
      strokes: analysis.bi,
      segments: analysis.segments,
      higherSegments: analysis.superSegments,
      hubs: [...analysis.biHubs, ...analysis.segmentHubs, ...analysis.superHubs],
      expandedHubs: [...analysis.biUpgrades, ...analysis.segmentUpgrades, ...analysis.superUpgrades],
      trends: [...analysis.biTrends, ...analysis.segmentTrends, ...analysis.superTrends],
      marks: [...analysis.biMarks, ...analysis.segmentMarks, ...analysis.superMarks],
    },
    null,
    2,
  );
}

const COLUMNS = [
  'type', 'id', 'level', 'kind', 'start_time', 'end_time', 'start_price', 'end_price',
  'high', 'low', 'zg', 'zd', 'gg', 'dd', 'state', 'pending', 'enter_area', 'leave_area',
] as const;

type Row = Partial<Record<(typeof COLUMNS)[number], string | number | boolean>>;

function cell(value: string | number | boolean | undefined): string {
  if (value === undefined) return '';
  const text = String(value);
  return /[",\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

/** One flat table for pandas: one row per stroke, segment, hub, expanded hub, trend type and mark. */
export function exportCsv(analysis: Analysis): string {
  const rows: Row[] = [];
  for (const bi of analysis.bi) {
    rows.push({
      type: 'stroke', id: bi.id, level: 'bi', kind: bi.direction, start_time: bi.startTime, end_time: bi.endTime,
      start_price: bi.startPrice, end_price: bi.endPrice, high: bi.high, low: bi.low,
    });
  }
  for (const seg of analysis.segments) {
    rows.push({
      type: 'segment', id: seg.id, level: 'segment', kind: seg.direction, start_time: seg.startTime, end_time: seg.endTime,
      start_price: seg.startPrice, end_price: seg.endPrice, high: seg.high, low: seg.low,
      state: seg.finished ? 'finished' : 'unfinished',
    });
  }
  for (const seg of analysis.superSegments) {
    rows.push({
      type: 'segment', id: seg.id, level: 'super', kind: seg.direction, start_time: seg.startTime, end_time: seg.endTime,
      start_price: seg.startPrice, end_price: seg.endPrice, high: seg.high, low: seg.low,
      state: seg.finished ? 'finished' : 'unfinished',
    });
  }
  for (const hub of [...analysis.biHubs, ...analysis.segmentHubs, ...analysis.superHubs]) {
    rows.push({
      type: 'hub', id: hub.id, level: hub.level, kind: hub.extended ? 'extended' : 'core', start_time: hub.startTime,
      end_time: hub.endTime, high: hub.zg, low: hub.zd, zg: hub.zg, zd: hub.zd, gg: hub.gg, dd: hub.dd, state: hub.status,
    });
  }
  for (const up of [...analysis.biUpgrades, ...analysis.segmentUpgrades, ...analysis.superUpgrades]) {
    rows.push({
      type: up.cause === 'nine' ? 'nine_swing_hub' : 'expanded_hub', id: up.id, level: up.level, kind: up.hubIds.join(' '), start_time: up.startTime,
      end_time: up.endTime, high: up.high, low: up.low, gg: up.gg, dd: up.dd,
    });
  }
  for (const trend of [...analysis.biTrends, ...analysis.segmentTrends, ...analysis.superTrends]) {
    rows.push({
      type: 'trend', id: trend.id, level: trend.level, kind: trend.kind, start_time: trend.startTime,
      end_time: trend.endTime, state: trend.state,
    });
  }
  for (const mark of [...analysis.biMarks, ...analysis.segmentMarks, ...analysis.superMarks]) {
    rows.push({
      type: 'mark', id: mark.hubId, level: mark.level, kind: mark.kind, start_time: mark.time, end_time: mark.time,
      start_price: mark.price, end_price: mark.price, pending: mark.pending,
      state: mark.divergence?.basis, enter_area: mark.divergence?.enterArea, leave_area: mark.divergence?.leaveArea,
    });
  }
  return [COLUMNS.join(','), ...rows.map((row) => COLUMNS.map((column) => cell(row[column])).join(','))].join('\n') + '\n';
}

export function exportFileName(symbol: string, timeframe: string, extension: 'csv' | 'json'): string {
  const safe = symbol.replace(/[^A-Za-z0-9._-]+/g, '_') || 'series';
  return `zhongshu-${safe}-${timeframe}.${extension}`;
}
