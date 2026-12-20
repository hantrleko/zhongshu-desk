import type { HorizonStat, KindStat } from '../engine/stats.ts';
import type { Lang } from '../i18n.ts';

export function statsCopy(lang: Lang): {
  title: string; run: string; note: string; empty: string; kind: string; count: string;
  horizon: (bars: number) => string; cell: (stat: HorizonStat) => string; mean: (stat: HorizonStat) => string; rate: (stat: HorizonStat) => string; countCell: (stat: KindStat) => string;
} {
  const pct = (value: number): string => `${value >= 0 ? '+' : ''}${(value * 100).toFixed(1)}%`;
  if (lang === 'zh') {
    return {
      title: '形态统计',
      run: '统计当前图',
      note: '逐根推进，在买卖点第一次出现的那根 K 线收盘记录，再看之后 N 根的涨跌（卖点按下跌为顺向）。样本只来自当前这一段历史，数量很少，不含交易成本，不是回测，也不是建议。',
      empty: '这段历史里没有出现买卖点。',
      kind: '类型',
      count: '出现 / 保留',
      horizon: (bars) => `${bars} 根后`,
      cell: (stat) => stat.samples === 0 || stat.winRate === null || stat.mean === null
        ? '—'
        : `顺向 ${Math.round(stat.winRate * 100)}% · 均值 ${pct(stat.mean)} · ${stat.samples} 次`,
      mean: (stat) => (stat.mean === null ? '—' : pct(stat.mean)),
      rate: (stat) => (stat.winRate === null ? '' : `顺向 ${Math.round(stat.winRate * 100)}%`),
      countCell: (stat) => `${stat.count} / ${stat.kept}`,
    };
  }
  return {
    title: 'Pattern statistics',
    run: 'Run on this chart',
    note: 'Walks bar by bar, records each mark at the close of the bar where it first appears, then measures the move N bars later (a fall counts in favour of a sell mark). Samples come from this one history, are few, ignore trading costs, and are neither a backtest nor advice.',
    empty: 'No marks appeared in this history.',
    kind: 'Kind',
    count: 'Seen / kept',
    horizon: (bars) => `After ${bars}`,
    cell: (stat) => stat.samples === 0 || stat.winRate === null || stat.mean === null
      ? '—'
      : `in favour ${Math.round(stat.winRate * 100)}% · mean ${pct(stat.mean)} · n=${stat.samples}`,
    mean: (stat) => (stat.mean === null ? '—' : pct(stat.mean)),
    rate: (stat) => (stat.winRate === null ? '' : `${Math.round(stat.winRate * 100)}% in favour`),
    countCell: (stat) => `${stat.count} / ${stat.kept}`,
  };
}
