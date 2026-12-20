import type { Analysis } from '../engine/types.ts';
import type { Lang } from '../i18n.ts';

/** Fewer bars than this cannot show a stroke, so replay never goes below it. */
export const REPLAY_MIN_BARS = 10;

export function clampReplay(count: number, total: number): number {
  if (total <= 0) return 0;
  return Math.min(total, Math.max(Math.min(REPLAY_MIN_BARS, total), Math.round(count)));
}

/** Replay opens a little before the end so the first steps already show structure changing. */
export function replayStart(total: number): number {
  return clampReplay(total - 60, total);
}

export interface ReplayDelta {
  strokes: number;
  segments: number;
  hubs: number;
  marks: number;
  /** The last stroke kept its start but moved its end: it extended. */
  lastStrokeMoved: boolean;
  /** A stroke that existed before now starts or ends elsewhere, or is gone: history was rewritten. */
  rewritten: boolean;
}

/** What one replay step changed, comparing the analysis before and after. */
export function replayDelta(before: Analysis, after: Analysis): ReplayDelta {
  const shared = Math.min(before.bi.length, after.bi.length);
  let rewritten = after.bi.length < before.bi.length;
  let lastStrokeMoved = false;
  for (let i = 0; i < shared; i += 1) {
    const a = before.bi[i];
    const b = after.bi[i];
    if (a.startTime === b.startTime && a.endTime === b.endTime) continue;
    if (i === before.bi.length - 1 && a.startTime === b.startTime && a.direction === b.direction) lastStrokeMoved = true;
    else rewritten = true;
  }
  return {
    strokes: after.bi.length - before.bi.length,
    segments: after.segments.length - before.segments.length,
    hubs: after.biHubs.length + after.segmentHubs.length - before.biHubs.length - before.segmentHubs.length,
    marks: after.biMarks.length + after.segmentMarks.length - before.biMarks.length - before.segmentMarks.length,
    lastStrokeMoved,
    rewritten,
  };
}

function signed(value: number): string {
  return value > 0 ? `+${value}` : String(value);
}

export function replayLine(delta: ReplayDelta, lang: Lang): string {
  const parts: string[] = [];
  const zh = lang === 'zh';
  if (delta.rewritten) parts.push(zh ? '前面的笔被改写' : 'earlier strokes rewritten');
  else if (delta.lastStrokeMoved) parts.push(zh ? '末笔延伸' : 'last stroke extended');
  if (delta.strokes) parts.push(zh ? `笔 ${signed(delta.strokes)}` : `strokes ${signed(delta.strokes)}`);
  if (delta.segments) parts.push(zh ? `线段 ${signed(delta.segments)}` : `segments ${signed(delta.segments)}`);
  if (delta.hubs) parts.push(zh ? `中枢 ${signed(delta.hubs)}` : `hubs ${signed(delta.hubs)}`);
  if (delta.marks) parts.push(zh ? `买卖点 ${signed(delta.marks)}` : `marks ${signed(delta.marks)}`);
  if (parts.length === 0) return zh ? '结构没有变化' : 'no structural change';
  return parts.join(zh ? '，' : ', ');
}

export function replayCopy(lang: Lang): {
  open: string; exit: string; back: string; forward: string; play: string; pause: string;
  position: (count: number, total: number) => string; share: string; shared: string; csv: string; json: string;
} {
  return lang === 'zh'
    ? {
        open: '结构回放', exit: '退出回放', back: '上一根', forward: '下一根', play: '播放', pause: '暂停',
        position: (count, total) => `第 ${count} / ${total} 根`,
        share: '复制链接', shared: '链接已复制', csv: '导出 CSV', json: '导出 JSON',
      }
    : {
        open: 'Replay', exit: 'Exit replay', back: 'Previous bar', forward: 'Next bar', play: 'Play', pause: 'Pause',
        position: (count, total) => `Bar ${count} / ${total}`,
        share: 'Copy link', shared: 'Link copied', csv: 'Export CSV', json: 'Export JSON',
      };
}
