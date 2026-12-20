import { resolveEngineOptions } from '../src/engine/options.ts';
import { describe, expect, it } from 'vitest';
import { analyze } from '../src/engine/analyze.ts';
import { DEFAULT_ENGINE_OPTIONS } from '../src/engine/options.ts';
import { exportCsv, exportFileName, exportJson } from '../src/ui/export.ts';
import { clampReplay, replayCopy, replayDelta, replayLine, replayStart } from '../src/ui/replay.ts';
import { readShare, writeShare, type ShareState } from '../src/ui/share.ts';
import bars300308 from './fixtures/bars-300308-daily.json';

const bars = bars300308.bars;

describe('share links', () => {
  const state: ShareState = {
    timeframe: 'W',
    level: 'segment',
    layers: { bi: true, seg: false, zs: true, bsp: false },
    ma: false,
    higher: true,
    options: resolveEngineOptions({ biMode: 'new', biStrictEnd: true, quasiMarks: true, forceMetric: 'peak' }),
    lang: 'en',
  };

  it('round-trips the whole view and keeps the symbol', () => {
    const params = writeShare(new URLSearchParams('symbol=300308'), state);
    expect(params.get('symbol')).toBe('300308');
    expect(readShare(`?${params.toString()}`)).toEqual(state);
  });

  it('round-trips a view with every layer off and default rules', () => {
    const plain: ShareState = {
      ...state,
      layers: { bi: false, seg: false, zs: false, bsp: false },
      higher: false,
      options: { ...DEFAULT_ENGINE_OPTIONS },
    };
    const params = writeShare(new URLSearchParams('rules=new'), plain);
    expect(params.get('layers')).toBe('-');
    expect(params.has('rules')).toBe(false);
    const back = readShare(`?${params.toString()}`);
    expect(back.layers).toEqual(plain.layers);
    expect(back.options).toBeUndefined();
  });

  it('ignores missing and invalid parts', () => {
    expect(readShare('?symbol=AAPL')).toEqual({});
    expect(readShare('?tf=2h&level=x&layers=bq&lang=fr')).toEqual({});
  });
});

describe('structure export', () => {
  const analysis = analyze(bars);

  it('writes one CSV row per structure with a fixed header', () => {
    const lines = exportCsv(analysis).trimEnd().split('\n');
    expect(lines[0].startsWith('type,id,level,kind,start_time,end_time')).toBe(true);
    const width = lines[0].split(',').length;
    for (const line of lines) expect(line.split(',')).toHaveLength(width);
    const count = (type: string): number => lines.filter((line) => line.startsWith(`${type},`)).length;
    expect(count('stroke')).toBe(analysis.bi.length);
    expect(count('segment')).toBe(analysis.segments.length + analysis.superSegments.length);
    expect(count('hub')).toBe(analysis.biHubs.length + analysis.segmentHubs.length);
    expect(count('mark')).toBe(analysis.biMarks.length + analysis.segmentMarks.length);
    expect(count('trend')).toBe(analysis.biTrends.length + analysis.segmentTrends.length);
  });

  it('writes JSON that parses back to the same structures', () => {
    const meta = { symbol: '300308', timeframe: 'D', source: 'lesson', bars: bars.length, options: { ...DEFAULT_ENGINE_OPTIONS } };
    const parsed = JSON.parse(exportJson(analysis, meta)) as { meta: unknown; strokes: unknown; marks: unknown[] };
    expect(parsed.meta).toEqual(meta);
    expect(parsed.strokes).toEqual(JSON.parse(JSON.stringify(analysis.bi)));
    expect(parsed.marks).toHaveLength(analysis.biMarks.length + analysis.segmentMarks.length);
  });

  it('builds a safe file name', () => {
    expect(exportFileName('00700.HK', 'D', 'csv')).toBe('zhongshu-00700.HK-D.csv');
    expect(exportFileName('a/b c', '1h', 'json')).toBe('zhongshu-a_b_c-1h.json');
  });
});

describe('replay', () => {
  it('clamps the position between the minimum and the series length', () => {
    expect(clampReplay(0, 200)).toBe(10);
    expect(clampReplay(500, 200)).toBe(200);
    expect(clampReplay(3, 5)).toBe(5);
    expect(clampReplay(3, 0)).toBe(0);
    expect(replayStart(200)).toBe(140);
    expect(replayStart(30)).toBe(10);
  });

  it('reports nothing when a bar changes no structure', () => {
    const same = analyze(bars);
    const delta = replayDelta(same, same);
    expect(delta).toEqual({ strokes: 0, segments: 0, hubs: 0, marks: 0, lastStrokeMoved: false, rewritten: false });
    expect(replayLine(delta, 'zh')).toBe('结构没有变化');
    expect(replayLine(delta, 'en')).toBe('no structural change');
  });

  it('sees strokes appear and extend while stepping through real bars', () => {
    let previous = analyze(bars.slice(0, 60));
    let added = 0;
    let moved = 0;
    for (let count = 61; count <= bars.length; count += 1) {
      const next = analyze(bars.slice(0, count));
      const delta = replayDelta(previous, next);
      expect(delta.strokes).toBe(next.bi.length - previous.bi.length);
      if (delta.strokes > 0) added += 1;
      if (delta.lastStrokeMoved) moved += 1;
      previous = next;
    }
    expect(added).toBeGreaterThan(0);
    expect(moved).toBeGreaterThan(0);
  });

  it('words a step in both languages', () => {
    const delta = { strokes: 1, segments: 0, hubs: -1, marks: 0, lastStrokeMoved: true, rewritten: false };
    expect(replayLine(delta, 'zh')).toBe('末笔延伸，笔 +1，中枢 -1');
    expect(replayLine(delta, 'en')).toBe('last stroke extended, strokes +1, hubs -1');
    expect(replayCopy('zh').position(3, 9)).toBe('第 3 / 9 根');
  });
});
