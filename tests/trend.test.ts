import { describe, expect, it } from 'vitest';
import { analyze } from '../src/engine/analyze.ts';
import { findTrends, findUpgrades } from '../src/engine/trend.ts';
import type { Hub, Mark } from '../src/engine/types.ts';
import { trendLine, upgradeLine } from '../src/ui/trend-copy.ts';
import bars300308 from './fixtures/bars-300308-daily.json';

function hub(n: number, dd: number, zd: number, zg: number, gg: number): Hub {
  return {
    id: `bi-hub-${n}`,
    level: 'bi',
    startTime: n * 100,
    endTime: n * 100 + 50,
    startSwing: n * 4,
    endSwing: n * 4 + 2,
    zg,
    zd,
    gg,
    dd,
    memberIds: [],
    status: 'left-up',
    extended: false,
    enterDirection: 'up',
    leaveDirection: 'up',
  };
}

function mark(kind: Mark['kind'], hubId: string): Mark {
  return { kind, time: 1, price: 1, hubId, level: 'bi', pending: false };
}

describe('hub expansion', () => {
  it('merges neighbours whose fluctuation ranges overlap and keeps the shared band', () => {
    const hubs = [hub(1, 10, 12, 16, 20), hub(2, 18, 21, 24, 28), hub(3, 40, 42, 44, 46)];
    const upgrades = findUpgrades(hubs, 'bi');
    expect(upgrades).toHaveLength(1);
    expect(upgrades[0]).toMatchObject({ hubIds: ['bi-hub-1', 'bi-hub-2'], low: 18, high: 20, dd: 10, gg: 28 });
    expect(upgrades[0].startTime).toBe(100);
    expect(upgrades[0].endTime).toBe(250);
  });

  it('does not merge ranges that only touch', () => {
    expect(findUpgrades([hub(1, 10, 12, 16, 20), hub(2, 20, 22, 24, 28)], 'bi')).toEqual([]);
  });

  it('stops a chain when the next hub misses the running band', () => {
    const hubs = [hub(1, 10, 12, 16, 20), hub(2, 18, 21, 24, 28), hub(3, 26, 30, 32, 36)];
    const upgrades = findUpgrades(hubs, 'bi');
    expect(upgrades.map((item) => item.hubIds)).toEqual([['bi-hub-1', 'bi-hub-2']]);
  });
});

describe('trend types', () => {
  it('calls one hub a consolidation that is still open', () => {
    const hubs = [hub(1, 10, 12, 16, 20)];
    expect(findTrends(hubs, [], [], 'bi')).toMatchObject([{ kind: 'range', hubCount: 1, state: 'open' }]);
  });

  it('calls rising non-overlapping hubs an uptrend', () => {
    const hubs = [hub(1, 10, 12, 16, 20), hub(2, 22, 24, 26, 30), hub(3, 32, 34, 36, 40)];
    const trends = findTrends(hubs, [], [], 'bi');
    expect(trends).toHaveLength(1);
    expect(trends[0]).toMatchObject({ kind: 'up', hubCount: 3, startTime: 100, endTime: 350, state: 'open' });
  });

  it('splits when direction turns and marks earlier trend types done', () => {
    const hubs = [hub(1, 10, 12, 16, 20), hub(2, 22, 24, 26, 30), hub(3, 2, 4, 6, 8), hub(4, -8, -6, -4, -2)];
    const trends = findTrends(hubs, [], [], 'bi');
    expect(trends.map((item) => [item.kind, item.hubIds.length, item.state])).toEqual([
      ['up', 2, 'done'],
      ['down', 2, 'open'],
    ]);
  });

  it('counts an expansion as a single hub, so it cannot be a trend by itself', () => {
    const hubs = [hub(1, 10, 12, 16, 20), hub(2, 18, 21, 24, 28)];
    const trends = findTrends(hubs, findUpgrades(hubs, 'bi'), [], 'bi');
    expect(trends).toMatchObject([{ kind: 'range', hubCount: 1, hubIds: ['bi-hub-1', 'bi-hub-2'] }]);
  });

  it('flags the last trend type as diverged only for a first-class mark against it', () => {
    const hubs = [hub(1, 10, 12, 16, 20), hub(2, 22, 24, 26, 30)];
    expect(findTrends(hubs, [], [mark('sell1', 'bi-hub-2')], 'bi')[0].state).toBe('diverged');
    expect(findTrends(hubs, [], [mark('buy1', 'bi-hub-2')], 'bi')[0].state).toBe('open');
    expect(findTrends(hubs, [], [mark('sell1', 'bi-hub-1')], 'bi')[0].state).toBe('open');
    expect(findTrends(hubs, [], [mark('sell3', 'bi-hub-2')], 'bi')[0].state).toBe('open');
  });

  it('covers every hub exactly once on real bars', () => {
    const analysis = analyze(bars300308.bars);
    expect(analysis.biTrends.flatMap((item) => item.hubIds)).toEqual(analysis.biHubs.map((item) => item.id));
    expect(analysis.biTrends.at(-1)?.state).not.toBe('done');
    for (const trend of analysis.biTrends.slice(0, -1)) expect(trend.state).toBe('done');
  });

  it('writes the trend and expansion lines in both languages', () => {
    const hubs = [hub(1, 10, 12, 16, 20), hub(2, 18, 21, 24, 28)];
    const [upgrade] = findUpgrades(hubs, 'bi');
    const [trend] = findTrends(hubs, [upgrade], [], 'bi');
    expect(trendLine(trend, 'zh')).toBe('盘整 · 1\u00a0个中枢 · 未完成');
    expect(trendLine(trend, 'en')).toBe('Consolidation · 1\u00a0hub · unfinished');
    expect(upgradeLine(upgrade, (value) => value.toFixed(2), 'zh')).toContain('18.00–20.00');
  });
});
