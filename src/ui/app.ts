import { Overview } from '../chart/overview.ts';
import { buildResearch, validResearchBars } from './research.ts';
import { researchCopy, researchCommentary, scenarioText, trendTitle, levelPosition, rangeAssessment } from './research-copy.ts';
import { loadComparison, matchesQuote, type ComparisonRow } from './comparison.ts';
import { DeskChart, structureSwingLabels } from '../chart/desk-chart.ts';
import type { ChartLabels } from '../chart/hub-primitive.ts';
import { computeMacd, computeSma, volumePoints } from '../data/indicators.ts';
import { applyTimeframe, type Timeframe } from '../data/resample.ts';
import {
  applyLayerVisibility,
  canSelectTimeframe,
  emptyHubReason,
  lastBarClock,
  resolveShownTimeframe,
} from './clarity.ts';
import { fixtureById, fixtures, type Fixture } from '../data/fixtures.ts';
import {
  fetchPublicQuote,
  isValidSymbol,
  mapSymbol,
  QuoteError,
  type MarketKind,
  type PublicQuote,
  type QuoteSource,
} from '../data/quote.ts';
import { analyze, levelView } from '../engine/analyze.ts';
import { ENGINE_FLAGS, FORCE_METRICS, type EngineOptions } from '../engine/options.ts';
import { divergenceLine, markNames } from './mark-copy.ts';
import { higherBands, higherCopy, higherTimeframe, nestedCopy } from './higher-level.ts';
import { findNested } from '../engine/nested.ts';
import { parseCsvBars } from '../data/csv.ts';
import { structureSummary } from './summary.ts';
import { exportCsv, exportFileName, exportJson } from './export.ts';
import { clampReplay, replayCopy, replayDelta, replayLine, replayStart } from './replay.ts';
import { readShare, writeShare } from './share.ts';
import { loadQuoteCached, type QuoteStore } from '../data/quote-cache.ts';
import { markStats, STAT_HORIZONS, walkForwardMarks, type KindStat } from '../engine/stats.ts';
import { scanCopy, scanLine, scanSymbols, type ScanRow } from './scan.ts';
import { statsCopy } from './stats-copy.ts';
import { trendCopy, trendKindName, trendLine, trendStateName, upgradeLine } from './trend-copy.ts';
import type { DrawnFrame } from '../chart/hub-primitive.ts';
import { ENGINE_STORAGE_KEY, optionsCopy, parseStoredOptions, STRUCTURE_FLAGS } from './options-copy.ts';
import { priceBand } from '../engine/readout.ts';
import type { Analysis, Bar, Hub, HubLevel, HubUpgrade, Mark, Segment, TrendType } from '../engine/types.ts';
import { formatChange, formatDayNowrap, formatDayRange, formatPercent, formatPrice, formatVolume } from '../format.ts';
import { copy, type Lang, type ReadingInput } from '../i18n.ts';

interface LiveSource {
  symbol: string;
  source: QuoteSource;
  name?: string;
}

interface WatchSnapshot {
  name?: string;
  last?: number;
  changePercent?: number;
}

const SYMBOL_STORAGE_KEY = 'zhongshu-desk:symbol';
const DEFAULT_SYMBOL = '300308';

const WATCH_NAMES: Record<string, string> = {
  '300308': '中际旭创',
  '600519': '贵州茅台',
  '000001': '平安银行',
  '300750': '宁德时代',
  '688772': '珠海冠宇',
};

const WATCHLIST: Array<{ symbol: string; market: MarketKind }> = [
  { symbol: '300308', market: 'ashare' },
  { symbol: '600519', market: 'ashare' },
  { symbol: '000001', market: 'ashare' },
  { symbol: '300750', market: 'ashare' },
  { symbol: '688772', market: 'ashare' },
  { symbol: 'AAPL', market: 'us' },
  { symbol: 'MSFT', market: 'us' },
  { symbol: 'NVDA', market: 'us' },
  { symbol: 'TSLA', market: 'us' },
];

function readStoredSymbol(): string {
  try {
    return localStorage.getItem(SYMBOL_STORAGE_KEY)?.trim() ?? '';
  } catch {
    return '';
  }
}

function readStoredOptions(): EngineOptions {
  try {
    return parseStoredOptions(localStorage.getItem(ENGINE_STORAGE_KEY));
  } catch {
    return parseStoredOptions(null);
  }
}

function persistDisplaySymbol(symbol: string): void {
  try {
    localStorage.setItem(SYMBOL_STORAGE_KEY, symbol);
  } catch {
    // Private mode or a blocked store should not stop the quote from loading.
  }
  try {
    const url = new URL(window.location.href);
    url.searchParams.set('symbol', symbol);
    history.replaceState(history.state, '', `${url.pathname}${url.search}${url.hash}`);
  } catch {
    // Ignore if the history API is unavailable.
  }
}

export function bootSymbol(
  search = typeof window === 'undefined' ? '' : window.location.search,
  stored = typeof window === 'undefined' ? '' : readStoredSymbol(),
): string {
  const fromUrl = new URLSearchParams(search).get('symbol')?.trim() ?? '';
  if (isValidSymbol(fromUrl)) return fromUrl;
  if (isValidSymbol(stored)) return stored;
  return DEFAULT_SYMBOL;
}

const MA_LINES = [
  { period: 5, color: '#8f8a7c' },
  { period: 10, color: '#6f8fb8' },
  { period: 20, color: '#9a7fb0' },
] as const;

function must<T extends HTMLElement>(id: string): T {
  const node = document.getElementById(id);
  if (!node) throw new Error(`Missing #${id}`);
  return node as T;
}

function element(tag: string, className?: string, text?: string): HTMLElement {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function sourceName(source: QuoteSource): string {
  switch (source) {
    case 'tencent':
      return 'Tencent';
    case 'eastmoney':
      return 'Eastmoney';
    case 'yahoo':
      return 'Yahoo';
    case 'yahoo-allorigins':
      return 'Yahoo / allorigins';
    case 'stooq':
      return 'Stooq';
  }
}

export function startDesk(): void {
  const quoteForm = must<HTMLFormElement>('quote-form');
  const customSymbol = must<HTMLInputElement>('custom-symbol');
  const langButton = must<HTMLButtonElement>('lang');
  const methodsButton = must<HTMLButtonElement>('methods-open');
  const methodsClose = must<HTMLButtonElement>('methods-close');
  const dialog = must<HTMLDialogElement>('methods');
  const methodsTitle = must<HTMLHeadingElement>('methods-title');
  const methodsBody = must<HTMLElement>('methods-body');
  const chartHost = must<HTMLElement>('chart');
  const banner = must<HTMLElement>('banner');
  const studyTitle = must<HTMLElement>('study-title');
  const stageReading = must<HTMLElement>('stage-reading');
  const studyBlurb = must<HTMLElement>('study-blurb');
  const sourceLine = must<HTMLElement>('source-line');
  const timeframeLine = must<HTMLElement>('timeframe-line');
  const freshnessLine = must<HTMLElement>('freshness-line');
  const levelNote = must<HTMLElement>('level-note');
  const legend = must<HTMLElement>('chart-legend');
  const structureCount = must<HTMLElement>('structure-count');
  const levelBi = must<HTMLButtonElement>('level-bi');
  const levelSeg = must<HTMLButtonElement>('level-seg');
  const levelSuper = must<HTMLButtonElement>('level-super');
  const fitAll = must<HTMLButtonElement>('fit-all');
  const layerAll = must<HTMLButtonElement>('layer-all');
  const layerNone = must<HTMLButtonElement>('layer-none');
  const layerBi = must<HTMLButtonElement>('layer-bi');
  const layerSeg = must<HTMLButtonElement>('layer-seg');
  const layerZs = must<HTMLButtonElement>('layer-zs');
  const layerBsp = must<HTMLButtonElement>('layer-bsp');
  const layerMa = must<HTMLButtonElement>('layer-ma');
  const marketA = must<HTMLButtonElement>('market-ashare');
  const marketUs = must<HTMLButtonElement>('market-us');
  const watchItems = must<HTMLElement>('watch-items');
  const quoteBoard = must<HTMLElement>('quote-board');
  const tfButtons = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-tf]'));
  const callout = must<HTMLElement>('callout');
  const hubList = must<HTMLElement>('hub-list');
  const selectStatus = must<HTMLElement>('select-status');
  const footerChart = must<HTMLElement>('footer-chart');
  const footerAdvice = must<HTMLElement>('footer-advice');
  const desk = must<HTMLElement>('desk');
  const tabChart = must<HTMLButtonElement>('tab-chart');
  const tabWatch = must<HTMLButtonElement>('tab-watch');
  const tabDock = must<HTMLButtonElement>('tab-dock');
  const stage = must<HTMLElement>('chart').closest('section');

  let lang: Lang = 'zh';
  const fixtureId = fixtures[0].id;
  let live: LiveSource | null = null;
  let lastQuote: PublicQuote | null = null;
  let market: MarketKind = 'ashare';
  let timeframe: Timeframe = 'D';
  let level: HubLevel = 'bi';
  let layers = { bi: true, seg: true, zs: true, bsp: true };
  let showMa = true;
  let showHigher = true;
  let higherBars: Bar[] = [];
  let higherSerial = 0;
  let selectedId: string | null = null;
  let rawBars: Bar[] = [];
  let shownBars: Bar[] = [];
  let fullBars: Bar[] = [];
  let replayCount: number | null = null;
  let replayTimer: number | null = null;
  let replayNote = '';
  let cacheInfo: { cachedAt: number; stale: boolean } | null = null;
  let autoRefresh = false;
  let refreshing = false;
  let scanSerial = 0;
  let scanning = false;
  const scanRows = new Map<string, ScanRow>();
  let stats: KindStat[] | null = null;
  const quoteStore: QuoteStore | null = (() => {
    try {
      return window.localStorage;
    } catch {
      return null;
    }
  })();
  const usableQuote = (quote: PublicQuote): boolean => validResearchBars(quote.bars);
  const cachedQuote = async (symbol: string, tf: Timeframe): Promise<PublicQuote> =>
    (await loadQuoteCached(symbol, tf, { store: quoteStore, load: fetchPublicQuote, valid: usableQuote })).quote;
  let engineOptions: EngineOptions = readStoredOptions();
  let analysis: Analysis = analyze(rawBars, engineOptions);
  let requestSerial = 0;
  let fitNext = true;
  let failedSymbol: string | null = null;
  let comparisonRows: ComparisonRow[] = [];
  let selectedLevel: string | null = null;
  let mobilePanel: 'chart' | 'watch' | 'dock' = 'chart';
  const watchCache = new Map<string, WatchSnapshot>();

  const overview = new Overview(must<HTMLElement>('overview'), (index) => chart.centerOn(index));
  const chart = new DeskChart(chartHost, (id) => {
    selectedId = selectedId === id ? null : id;
    paint(false);
    const hub = activeHubs().find((item) => item.id === selectedId);
    if (hub) chart.reveal(hub.startTime, hub.endTime);
    announce();
  });

  function text(): ReturnType<typeof copy> {
    return copy(lang);
  }

  /** The gold line: segments, or segments of segments at the top level. */
  function levelSegments(): Segment[] {
    return level === 'super' ? analysis.superSegments : analysis.segments;
  }

  function activeHubs(): Hub[] {
    return levelView(analysis, level).hubs;
  }

  function activeUpgrades(): HubUpgrade[] {
    return levelView(analysis, level).upgrades;
  }

  function activeTrends(): TrendType[] {
    return levelView(analysis, level).trends;
  }

  function chartFrames(): DrawnFrame[] {
    if (!layers.zs) return [];
    const label = trendCopy(lang).upgradeFrame;
    const frames: DrawnFrame[] = activeUpgrades().map((item) => ({
      startTime: item.startTime,
      endTime: item.endTime,
      high: item.high,
      low: item.low,
      label,
      tone: 'upgrade',
    }));
    const higher = higherTimeframe(shownTimeframe());
    if (showHigher && higher && higherBars.length > 0) {
      const frame = higherCopy(lang, higher).frame;
      for (const band of higherBands(higherBars, shownBars, engineOptions)) {
        frames.push({ startTime: band.startTime, endTime: band.endTime, high: band.high, low: band.low, label: frame, tone: 'higher' });
      }
    }
    return frames;
  }

  /** Bars of the level above the shown one: resampled for lessons, a second quote for live symbols. */
  function refreshHigher(): void {
    const serial = ++higherSerial;
    higherBars = [];
    const higher = higherTimeframe(shownTimeframe());
    if (!higher) return;
    if (!live) {
      if (higher === 'W') higherBars = applyTimeframe(rawBars, 'W');
      return;
    }
    const row = comparisonRows.find((item) => item.timeframe === higher);
    if (row?.status === 'ready') {
      higherBars = row.quote.bars;
      return;
    }
    if (higher === 'D' || higher === 'W') return;
    const symbol = live.symbol;
    void cachedQuote(symbol, higher)
      .then((quote) => {
        if (serial !== higherSerial || !matchesQuote(quote, symbol, higher)) return;
        higherBars = quote.bars;
        paint(false);
      })
      .catch(() => undefined);
  }

  let mainWindow: [number, number] | null = null;
  chart.onVisibleRange((from, to) => {
    overview.setWindow(from, to);
    mainWindow = [from, to];
    followMain();
  });
  let dockTab: 'structure' | 'quote' = 'structure';
  const PALETTE_KEY = 'zhongshu.palette';
  let paletteChoice: 'cn' | 'intl' | null = null;
  try {
    const stored = localStorage.getItem(PALETTE_KEY);
    if (stored === 'cn' || stored === 'intl') paletteChoice = stored;
  } catch { /* storage is optional */ }
  let paletteApplied = '';

  /** Red-up is the mainland convention, so A-share symbols start with it unless the reader chose otherwise. */
  const THEME_KEY = 'zhongshu.theme';
  let theme: 'ink' | 'paper' = 'ink';
  try {
    if (localStorage.getItem(THEME_KEY) === 'paper') theme = 'paper';
  } catch { /* storage is optional */ }

  function applyPalette(): void {
    const palette = paletteChoice ?? (market === 'ashare' ? 'cn' : 'intl');
    const chip = must<HTMLButtonElement>('palette-toggle');
    chip.textContent = lang === 'zh' ? '红涨绿跌' : 'Red up, green down';
    must<HTMLElement>('palette-label').textContent = lang === 'zh' ? '配色' : 'Colors';
    must<HTMLElement>('range-label').textContent = lang === 'zh' ? '视图' : 'View';
    must<HTMLElement>('tool-menu-label').textContent = lang === 'zh' ? '工具' : 'Tools';
    chip.setAttribute('aria-pressed', palette === 'cn' ? 'true' : 'false');
    const themeChip = must<HTMLButtonElement>('theme-toggle');
    themeChip.textContent = lang === 'zh' ? '宣纸底色' : 'Paper theme';
    themeChip.setAttribute('aria-pressed', theme === 'paper' ? 'true' : 'false');
    const applied = `${palette}/${theme}`;
    if (applied === paletteApplied) return;
    paletteApplied = applied;
    document.documentElement.dataset.palette = palette;
    document.documentElement.dataset.theme = theme;
    requestAnimationFrame(() => overview.draw());
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'paper' ? '#f4eddd' : '#0d0c0a');
    chart.setPalette();
    higherChart?.setPalette();
  }


  function renderDockTabs(): void {
    const structure = must<HTMLButtonElement>('dock-tab-structure');
    const quote = must<HTMLButtonElement>('dock-tab-quote');
    structure.textContent = lang === 'zh' ? '结构' : 'Structure';
    quote.textContent = lang === 'zh' ? '行情与指标' : 'Quote';
    structure.setAttribute('aria-pressed', dockTab === 'structure' ? 'true' : 'false');
    quote.setAttribute('aria-pressed', dockTab === 'quote' ? 'true' : 'false');
    must<HTMLElement>('dock-structure').hidden = dockTab !== 'structure';
    must<HTMLElement>('dock-quote').hidden = dockTab !== 'quote';
  }

  /** The three things to know at a glance: trend type, close against the latest hub, latest mark. */
  let focus = false;

  let imported: { name: string; bars: Bar[] } | null = null;
  let showGhosts = false;
  let ghosts: Array<Pick<Mark, 'kind' | 'time' | 'price'>> | null = null;
  let linked = false;
  let higherChart: DeskChart | null = null;

  /** Higher-timeframe bars up to the last shown bar, so replay never sees ahead. */
  function higherShown(): Bar[] {
    const last = shownBars[shownBars.length - 1];
    if (!last) return [];
    return higherBars.filter((bar) => bar.time <= last.time);
  }

  function higherAnalysis(bars: Bar[]): Analysis | null {
    if (bars.length === 0) return null;
    try {
      return analyze(bars, engineOptions);
    } catch {
      return null;
    }
  }

  /** The linked pane shows the same stretch of time as the main chart. */
  function followMain(): void {
    if (!linked || !higherChart || !mainWindow || shownBars.length === 0) return;
    const at = (index: number): number => shownBars[Math.min(shownBars.length - 1, Math.max(0, Math.round(index)))].time;
    higherChart.showSpan(at(mainWindow[0]), at(mainWindow[1]));
  }

  /** 区间套 list in the dock, and the linked higher-timeframe chart under the main one. */
  function renderNested(): void {
    const higher = higherTimeframe(shownTimeframe());
    const title = must<HTMLElement>('nested-title');
    const list = must<HTMLElement>('nested-list');
    const toggle = must<HTMLButtonElement>('linked-toggle');
    const pane = must<HTMLElement>('chart-higher');
    const bars = higher ? higherShown() : [];
    const upper = higherAnalysis(bars);
    const c = higher ? nestedCopy(lang, higher, shownTimeframe()) : null;
    toggle.textContent = lang === 'zh' ? '联动' : 'Linked';
    toggle.title = c ? c.linkedTip : lang === 'zh' ? '周线图没有更大的级别' : 'A weekly chart has no higher level';
    toggle.disabled = !higher;
    toggle.setAttribute('aria-pressed', linked ? 'true' : 'false');
    const show = linked && higher !== null && upper !== null;
    pane.hidden = !show;
    must<HTMLElement>('chart').parentElement?.classList.toggle('is-linked', show);
    title.hidden = !c || !upper;
    list.hidden = title.hidden;
    if (!c || !upper) return;
    title.textContent = c.title;
    const names = markNames(lang);
    const nested = findNested(bars, upper, analysis.biMarks);
    list.replaceChildren(
      ...(nested.length === 0
        ? [element('li', 'meta', c.empty)]
        : nested.slice(-4).reverse().map((item) => {
            const row = element('li', 'trend-row nested-row');
            row.append(element('strong', undefined, `${higherCopy(lang, higher).frame.replace(/中枢| hub/, '')} ${names[item.higher.kind]} ${formatPrice(item.higher.price)}`));
            row.append(element('div', item.lower ? 'meta seal-ok' : 'meta seal-wait', item.lower
              ? `${c.confirmed} · ${names[item.lower.kind]} ${formatPrice(item.lower.price)} · ${formatDayNowrap(item.lower.time)}`
              : c.waiting));
            row.append(element('div', 'meta', formatDayNowrap(item.higher.time)));
            return row;
          })),
    );
    if (!show) return;
    must<HTMLElement>('chart-higher-title').textContent = c.paneTitle;
    if (!higherChart) {
      higherChart = new DeskChart(must<HTMLElement>('chart-higher-host'), () => undefined);
      const other = higherChart;
      other.onCrosshair((time) => chart.pointAt(time));
      chart.onCrosshair((time) => other.pointAt(time));
    }
    const labelSet = labels();
    higherChart.setLocale(lang === 'zh' ? 'zh-Hans' : 'en-US');
    higherChart.setSeries({ bars, bi: upper.bi, segments: [], fit: false, ma: [], volume: [], macd: [] });
    higherChart.setOverlay({
      hubs: upper.biHubs,
      marks: upper.biMarks,
      selectedId: null,
      labels: labelSet,
      fontFamily: getComputedStyle(document.body).fontFamily || 'sans-serif',
      swings: [],
      frames: [],
    });
    followMain();
  }

  /** Marks that appeared on some earlier bar and are no longer in the final reading. */
  function goneMarks(): Array<Pick<Mark, 'kind' | 'time' | 'price'>> {
    if (!showGhosts) return [];
    if (!ghosts) {
      ghosts = walkForwardMarks(shownBars, level, engineOptions)
        .filter((event) => !event.kept)
        .map((event) => ({ kind: event.kind, time: event.markTime, price: event.markPrice }));
    }
    return ghosts;
  }

  function renderExtras(): void {
    const zh = lang === 'zh';
    const ghost = must<HTMLButtonElement>('layer-ghost');
    ghost.textContent = zh ? '曾现买卖点' : 'Vanished marks';
    ghost.title = zh
      ? '逐根 K 线推进时出现过、后来又消失或移走的买卖点，虚线框加“曾”字。数据长时计算要几秒。'
      : 'Marks that appeared as bars arrived and later vanished or moved. Dashed, prefixed “was”. Long histories take a few seconds.';
    ghost.setAttribute('aria-pressed', showGhosts ? 'true' : 'false');
    const summary = must<HTMLButtonElement>('export-summary');
    if (summary.dataset.done !== '1') summary.textContent = zh ? '复制结构摘要' : 'Copy structure summary';
    summary.disabled = shownBars.length === 0;
    must<HTMLButtonElement>('import-csv').textContent = zh ? '导入本地 CSV' : 'Import local CSV';
    must<HTMLButtonElement>('import-csv').title = zh
      ? '列：日期、开、高、低、收、量（可选），中英文表头都认。文件只在浏览器里读取，不上传。'
      : 'Columns: date, open, high, low, close, optional volume. The file is read in the browser and never uploaded.';
  }

  function renderFocus(): void {
    const toggle = must<HTMLButtonElement>('focus-toggle');
    desk.classList.toggle('is-focus', focus);
    toggle.setAttribute('aria-pressed', focus ? 'true' : 'false');
    toggle.textContent = lang === 'zh' ? (focus ? '退出专注' : '专注') : (focus ? 'Exit focus' : 'Focus');
    toggle.title = lang === 'zh' ? '收起两侧栏，图表铺满（F）' : 'Hide both side panels (F)';
  }

  /** The verdict is the status strip read aloud: trend first, then where price sits against the latest hub. */
  function renderVerdict(parts: string[], note: string): void {
    const zh = lang === 'zh';
    const line = parts.join(zh ? '，' : ', ');
    must<HTMLElement>('verdict').hidden = parts.length === 0;
    must<HTMLElement>('verdict-eyebrow').textContent = zh ? '判词' : 'Reading';
    must<HTMLElement>('verdict-line').textContent = line;
    must<HTMLElement>('verdict-note').textContent = note;
    must<HTMLElement>('focus-verdict').textContent = [line, note].filter(Boolean).join(zh ? ' · ' : ' · ');
  }

  function renderStatusStrip(): void {
    const strip = must<HTMLElement>('status-strip');
    strip.replaceChildren();
    if (shownBars.length === 0) {
      renderVerdict([], '');
      return;
    }
    const zh = lang === 'zh';
    const verdict: string[] = [];
    let verdictNote = '';
    const add = (label: string, value: string, tone: 'up' | 'down' | 'flat' | 'none'): void => {
      const item = element('li', `status-pill is-${tone}`);
      item.append(element('span', 'status-label', label), element('strong', undefined, value));
      strip.append(item);
    };
    const trend = activeTrends().at(-1);
    add(zh ? '走势' : 'Trend', trend ? `${trendKindName(trend.kind, lang)} · ${trendStateName(trend.state, lang)}` : (zh ? '未成形' : 'not formed'),
      trend ? (trend.kind === 'up' ? 'up' : trend.kind === 'down' ? 'down' : 'flat') : 'none');
    verdict.push(trend ? `${trendKindName(trend.kind, lang)}${zh ? '' : ', '}${trendStateName(trend.state, lang)}` : (zh ? '走势未成形' : 'No trend formed'));
    const hub = activeHubs().at(-1);
    const close = shownBars[shownBars.length - 1].close;
    if (hub) {
      const where = close > hub.zg ? 'above' : close < hub.zd ? 'below' : 'inside';
      const words = zh ? { above: '中枢上方', inside: '中枢内', below: '中枢下方' } : { above: 'above hub', inside: 'inside hub', below: 'below hub' };
      add(zh ? '位置' : 'Position', `${words[where]} ${formatPrice(hub.zd)}–${formatPrice(hub.zg)}`, where === 'above' ? 'up' : where === 'below' ? 'down' : 'flat');
      verdict.push(zh ? `价在${words[where]}` : `price ${words[where]}`);
    } else {
      add(zh ? '位置' : 'Position', zh ? '暂无中枢' : 'no hub yet', 'none');
    }
    const mark = activeMarks().at(-1);
    if (mark) {
      const ago = shownBars.filter((bar) => bar.time > mark.time).length;
      const pending = mark.pending ? (zh ? '待确认' : ' pending') : '';
      add(zh ? '最近买卖点' : 'Latest mark', zh ? `${markNames(lang)[mark.kind]}${pending} · ${ago} 根前` : `${markNames(lang)[mark.kind]}${pending} · ${ago} bars ago`,
        mark.kind.startsWith('buy') ? 'up' : 'down');
      verdictNote = zh ? `${markNames(lang)[mark.kind]}${pending}，${ago} 根 K 线前` : `${markNames(lang)[mark.kind]}${pending}, ${ago} bars ago`;
    } else {
      add(zh ? '最近买卖点' : 'Latest mark', zh ? '无' : 'none', 'none');
    }
    renderVerdict(verdict, verdictNote);
  }

  function renderStats(): void {
    const c = statsCopy(lang);
    must<HTMLElement>('stats-title').textContent = c.title;
    must<HTMLElement>('stats-note').textContent = c.note;
    const run = must<HTMLButtonElement>('stats-run');
    run.textContent = c.run;
    run.disabled = shownBars.length === 0;
    const body = must<HTMLElement>('stats-body');
    body.replaceChildren();
    if (stats === null) return;
    if (stats.length === 0) {
      body.append(element('p', 'meta', c.empty));
      return;
    }
    const table = document.createElement('table');
    table.className = 'stats-table';
    const head = document.createElement('tr');
    for (const title of [c.kind, c.count, ...STAT_HORIZONS.map((horizon) => c.horizon(horizon))]) {
      const th = element('th', undefined, title);
      th.setAttribute('scope', 'col');
      head.append(th);
    }
    table.append(head);
    const names = markNames(lang);
    for (const stat of stats) {
      const row = document.createElement('tr');
      const th = element('th', undefined, names[stat.kind]);
      th.setAttribute('scope', 'row');
      row.append(th, element('td', undefined, c.countCell(stat)));
      for (const horizon of stat.horizons) {
        const cell = document.createElement('td');
        cell.title = c.cell(horizon);
        if (horizon.samples === 0 || horizon.mean === null) cell.textContent = '—';
        else cell.append(element('strong', undefined, c.mean(horizon)), element('small', undefined, c.rate(horizon)));
        row.append(cell);
      }
      table.append(row);
    }
    body.append(table);
  }

  /** Re-read the live quote from the network without the loading banner; failures keep the chart as is. */
  async function refreshQuietly(): Promise<void> {
    if (!live || refreshing || replayCount !== null || notice.kind === 'loading' || document.hidden) return;
    const symbol = live.symbol;
    const tf = shownTimeframe();
    const serial = requestSerial;
    refreshing = true;
    try {
      const loaded = await loadQuoteCached(symbol, tf, { store: quoteStore, load: fetchPublicQuote, valid: usableQuote, force: true });
      if (serial !== requestSerial || replayCount !== null || loaded.stale || !matchesQuote(loaded.quote, symbol, tf)) return;
      lastQuote = loaded.quote;
      cacheInfo = null;
      rememberQuote(loaded.quote);
      useBars(loaded.quote.bars, false);
    } catch {
      // The next tick tries again.
    } finally {
      refreshing = false;
    }
  }

  function renderTrends(): void {
    const c = trendCopy(lang);
    must<HTMLElement>('trend-list-title').textContent = c.title;
    const list = must<HTMLElement>('trend-list');
    const trends = activeTrends();
    if (trends.length === 0) {
      list.replaceChildren(element('li', 'meta', c.empty));
      return;
    }
    list.replaceChildren(
      ...trends.map((trend) => {
        const row = element('li', trend === trends[trends.length - 1] ? 'trend-row is-latest' : 'trend-row');
        row.append(element('strong', undefined, trendLine(trend, lang)));
        row.append(element('div', 'meta', formatDayRange(trend.startTime, trend.endTime)));
        return row;
      }),
    );
  }

  function activeMarks(): Mark[] {
    return levelView(analysis, level).marks;
  }

  function currentFixture(): Fixture {
    if (imported) {
      const blurb = lang === 'zh' ? `本地文件，${imported.bars.length} 根 K 线，只在这台设备的浏览器里读取。` : `Local file, ${imported.bars.length} bars, read only in this browser.`;
      return { id: imported.name, title: { zh: imported.name, en: imported.name }, blurb: { zh: blurb, en: blurb }, turns: [], bars: imported.bars };
    }
    return fixtureById(fixtureId) ?? fixtures[0];
  }

  function shownTimeframe(): Timeframe {
    const shown = resolveShownTimeframe(timeframe, live !== null);
    timeframe = shown;
    return shown;
  }

  function timeframeWords(tf: Timeframe, ui: ReturnType<typeof copy>): string {
    if (tf === 'D') return ui.tfD;
    if (tf === 'W') return ui.tfW;
    return tf;
  }

  function adoptLesson(nextRaw: Bar[], fit: boolean): void {
    live = null;
    lastQuote = null;
    shownTimeframe();
    useBars(nextRaw, fit);
  }

  function loadLesson(): void {
    requestSerial += 1;
    comparisonRows = [];
    failedSymbol = null;
    notice = { kind: 'none' };
    adoptLesson(currentFixture().bars, true);
  }

  function labels(): ChartLabels {
    const ui = text();
    return {
      latest: ui.latestTag,
      selected: ui.selectedTag,
      zg: ui.zg,
      zd: ui.zd,
      markNames: markNames(lang),
      hub: ui.hubLabel,
      stroke: ui.strokeLabel,
      segment: ui.segmentLabel,
    };
  }

  function applyStaticCopy(): void {
    const ui = text();
    document.documentElement.lang = lang === 'zh' ? 'zh-Hans' : 'en';
    document.title = lang === 'zh' ? '中枢台' : 'Zhongshu Desk';
    document.querySelectorAll<HTMLElement>('[data-i18n]').forEach((node) => {
      const key = node.dataset.i18n;
      if (!key) return;
      const value = ui[key as keyof typeof ui];
      if (typeof value === 'string') node.textContent = value;
    });
    langButton.textContent = ui.langButton;
    langButton.setAttribute('aria-label', ui.langLabel);
    methodsButton.textContent = ui.methods;
    methodsClose.textContent = ui.close;
    fitAll.textContent = ui.fitAll;
    fitAll.title = ui.fitAllTip;
    must<HTMLButtonElement>('quote-submit').textContent = ui.read;
    customSymbol.placeholder = ui.placeholder;
    marketA.textContent = ui.marketA;
    marketUs.textContent = ui.marketUs;
    marketA.parentElement?.setAttribute('aria-label', ui.marketGroup);
    tabChart.textContent = ui.tabChart;
    tabWatch.textContent = ui.tabWatch;
    tabDock.textContent = ui.tabDock;
    const skip = document.querySelector('.skip');
    if (skip) skip.textContent = ui.skip;
    layerBi.textContent = ui.layerBi;
    layerSeg.textContent = ui.layerSeg;
    layerZs.textContent = ui.layerZs;
    layerBsp.textContent = ui.layerBsp;
    layerBi.title = ui.tipBi;
    layerSeg.title = ui.tipSeg;
    layerZs.title = ui.tipZs;
    layerBsp.title = ui.tipBsp;
    layerBi.setAttribute('aria-label', ui.tipBi);
    layerSeg.setAttribute('aria-label', ui.tipSeg);
    layerZs.setAttribute('aria-label', ui.tipZs);
    layerBsp.setAttribute('aria-label', ui.tipBsp);
    levelBi.title = ui.tipLevelBi;
    levelSeg.title = ui.tipLevelSeg;
    levelSuper.title = ui.tipLevelSuper;
    footerAdvice.textContent = ui.advice;
    const link = document.createElement('a');
    link.href = 'https://www.tradingview.com/';
    link.target = '_blank';
    link.rel = 'noreferrer noopener';
    link.textContent = ui.footerName;
    footerChart.replaceChildren(document.createTextNode(ui.footerBefore), link, document.createTextNode(ui.footerAfter));
    if (dialog.open) renderMethods();
  }

  function renderMethods(): void {
    const ui = text();
    methodsTitle.textContent = ui.methodsTitle;
    methodsBody.replaceChildren();
    for (const section of ui.methodSections) {
      methodsBody.append(element('h3', undefined, section.heading));
      for (const paragraph of section.paragraphs) methodsBody.append(element('p', undefined, paragraph));
    }
    methodsBody.append(element('h3', undefined, ui.legend));
    const list = document.createElement('ul');
    list.className = 'legend methods-legend';
    list.setAttribute('aria-label', ui.legend);
    for (const item of legendItems(ui)) list.append(legendItem(item));
    methodsBody.append(list);
  }

  type Notice =
    | { kind: 'none' }
    | { kind: 'loading'; symbol: string; timeframe: Timeframe }
    | { kind: 'fail'; headline: 'quote' | 'bad' | 'empty' | 'raw'; reasons: string[] };

  let notice: Notice = { kind: 'none' };

  function renderBanner(): void {
    const ui = text();
    if (notice.kind === 'none') {
      banner.hidden = true;
      banner.replaceChildren();
      banner.classList.remove('is-error');
      return;
    }
    banner.hidden = false;
    banner.classList.toggle('is-error', notice.kind === 'fail');
    const lines: string[] = [];
    if (notice.kind === 'loading') lines.push(ui.loading(notice.symbol, timeframeWords(notice.timeframe, ui)));
    if (notice.kind === 'fail') {
      if (notice.headline === 'quote') lines.push(ui.quoteFail);
      if (notice.headline === 'bad') lines.push(ui.badSymbol);
      if (notice.headline === 'empty') lines.push(ui.emptySymbol);
      if (notice.headline === 'raw') lines.push(lang === 'zh' ? '当前数据未通过结构校验，暂不更新研判。' : 'The data failed structure validation; the assessment was not updated.');

    }
    banner.replaceChildren(...lines.filter(Boolean).map((line) => element('p', undefined, line)));
    if (notice.kind === 'fail' && notice.reasons.length) {
      const details = document.createElement('details');
      details.className = 'source-errors';
      details.append(element('summary', undefined, lang === 'zh' ? '数据源返回明细' : 'Source diagnostics'));
      for (const reason of notice.reasons) details.append(element('p', undefined, reason));
      banner.append(details);
    }
    if (notice.kind === 'fail' && notice.headline === 'quote') {
      const actions = element('div', 'banner-actions');
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = ui.loadLesson;
      button.addEventListener('click', () => loadLesson());
      actions.append(button);
      banner.append(actions);
    }
  }

  function useBars(nextRaw: Bar[], fit: boolean): void {
    rawBars = nextRaw;
    // Public quotes already carry the requested interval; only lessons are resampled.
    fullBars = live ? rawBars.map(bar => ({ ...bar })) : applyTimeframe(rawBars, shownTimeframe());
    stopReplayTimer();
    replayCount = null;
    replayNote = '';
    refreshHigher();
    showBars(fit);
  }

  /** Analyse and draw the full series, or its first `replayCount` bars while replaying. */
  function showBars(fit: boolean): void {
    shownBars = replayCount === null ? fullBars : fullBars.slice(0, replayCount);
    stats = null;
    ghosts = null;
    chart.setReferenceLevel();
    selectedLevel = null;
    try {
      analysis = analyze(shownBars, engineOptions);
    } catch (error) {
      notice = { kind: 'fail', headline: 'raw', reasons: [error instanceof Error ? error.message : 'failed'] };
      renderBanner();
      return;
    }
    if (selectedId && !activeHubs().some((hub) => hub.id === selectedId)) selectedId = null;
    fitNext = fit;
    paint(false);
  }

  function renderProvenance(): void {
    const ui = text();
    const shown = shownTimeframe();
    const requested = timeframeWords(shown, ui);
    if (failedSymbol && shownBars.length === 0) {
      sourceLine.textContent = ui.fallbackLesson(failedSymbol);
    } else if (shownBars.length === 0) {
      sourceLine.textContent = ui.emptyQuote;
    } else {
      const source = live
        ? `${ui.provenanceQuote} · ${sourceName(live.source)} · ${live.symbol}${lastQuote?.name ? ` · ${lastQuote.name}` : ''}`
        : ui.provenanceLesson;
      const stamp = lastBarClock(shownBars[shownBars.length - 1], shown);
      const freshnessParts: string[] = [];
      if (stamp) freshnessParts.push(ui.lastBar(stamp));
      freshnessParts.push(ui.notRealtime);
      if (live) freshnessParts.push(lastQuote?.delayed ? ui.delayedYes : ui.maybeDelayed);
      if (live && cacheInfo) {
        const at = new Date(cacheInfo.cachedAt).toLocaleTimeString(lang === 'zh' ? 'zh-CN' : 'en-GB', { hour: '2-digit', minute: '2-digit' });
        if (lang === 'zh') freshnessParts.push(cacheInfo.stale ? `行情源暂不可用，显示 ${at} 的本地缓存` : `本地缓存 ${at}`);
        else freshnessParts.push(cacheInfo.stale ? `feeds unavailable, showing local copy from ${at}` : `local copy from ${at}`);
      }
      if (!live) freshnessParts.push(ui.teachingPrices);
      sourceLine.textContent = [source, ui.timeframeLine(requested, requested), freshnessParts.join(' · ')].filter(Boolean).join(' · ');
    }
    timeframeLine.textContent = '';
    freshnessLine.textContent = '';
  }

  type LegendItem = { swatch: string; color?: string; text: string; mark?: string };

  function legendItems(ui: ReturnType<typeof copy>, compact = false): LegendItem[] {
    const items: LegendItem[] = [
      { swatch: 'swatch', color: '#ece6d8', text: ui.legendBi },
      { swatch: 'swatch is-dashed', color: '#ece6d8', text: ui.legendBiOpen },
      { swatch: 'swatch', color: '#c8a45c', text: ui.legendSeg },
      { swatch: 'swatch is-dashed', color: '#c8a45c', text: ui.legendSegOpen },
      { swatch: 'swatch is-hub', text: ui.legendZs },
      ...(chartFrames().some((frame) => frame.tone === 'upgrade') ? [{ swatch: 'swatch is-frame is-upgrade', text: lang === 'zh' ? '扩展中枢' : 'Expanded hub' }] : []),
      ...(chartFrames().some((frame) => frame.tone === 'higher') ? [{ swatch: 'swatch is-frame is-higher', text: lang === 'zh' ? '大级别中枢' : 'Higher-level hub' }] : []),
      { swatch: 'swatch is-mark', text: ui.buy, mark: ui.buy },
      { swatch: 'swatch is-mark', text: ui.sell, mark: ui.sell },
    ];
    if (showMa) items.push({ swatch: 'swatch', color: '#8f8a7c', text: ui.legendMa });
    if (volumePoints(shownBars).length > 0) items.push({ swatch: 'swatch', color: '#9aa7b8', text: ui.legendVol });
    if (computeMacd(shownBars).length > 0) {
      items.push({ swatch: 'swatch', color: '#d6c07a', text: compact ? ui.legendMacdShort : ui.legendMacd });
    }
    return items;
  }

  function legendItem(item: LegendItem): HTMLLIElement {
    const row = document.createElement('li');
    const sample = document.createElement('span');
    sample.className = item.swatch;
    sample.setAttribute('aria-hidden', 'true');
    if (item.color) sample.style.color = item.color;
    if (item.mark) sample.textContent = item.mark === text().buy ? '↑' : '↓';
    row.append(sample, document.createTextNode(item.text));
    return row;
  }

  function renderLegend(): void {
    const ui = text();
    legend.setAttribute('aria-label', ui.legend);
    legend.replaceChildren();
    for (const item of legendItems(ui, true)) legend.append(legendItem(item));
  }

  function toneClass(value: number | undefined): string {
    if (!Number.isFinite(value) || value === 0 || value === undefined) return '';
    return value > 0 ? 'is-up' : 'is-down';
  }

  function renderWatchlist(): void {
    const active = live?.symbol ?? (shownBars.length && !live ? '' : '');
    const current = live?.symbol ?? customSymbol.value.trim().toUpperCase();
    watchItems.replaceChildren();
    const scanButton = must<HTMLButtonElement>('scan-run');
    scanButton.textContent = scanning ? scanCopy(lang).running : scanCopy(lang).run;
    scanButton.title = scanCopy(lang).tip;
    scanButton.disabled = scanning;
    const refreshChip = must<HTMLButtonElement>('auto-refresh');
    refreshChip.textContent = lang === 'zh' ? '自动刷新' : 'Auto refresh';
    refreshChip.title = lang === 'zh' ? '每 60 秒重新读取一次公开行情，页面在后台或回放时暂停。' : 'Re-reads the public quote every 60 seconds; paused in the background and during replay.';
    refreshChip.setAttribute('aria-pressed', autoRefresh ? 'true' : 'false');
    for (const item of WATCHLIST) {
      if (market !== 'other' && item.market !== market) continue;
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'watch-item';
      const mapped = mapSymbol(item.symbol);
      const snapshot = watchCache.get(mapped.display) ?? watchCache.get(item.symbol);
      if (live && (live.symbol === mapped.display || live.symbol === item.symbol || current === mapped.display)) {
        button.classList.add('is-active');
      }
      void active;
      const code = element('span', 'watch-code', mapped.display);
      const change = document.createElement('span');
      change.className = `watch-change ${toneClass(snapshot?.changePercent)}`;
      change.textContent = snapshot && Number.isFinite(snapshot.changePercent) ? formatPercent(snapshot.changePercent as number) : '';
      button.append(code, change);
      const name = snapshot?.name ?? WATCH_NAMES[mapped.display] ?? WATCH_NAMES[item.symbol];
      if (name) button.append(element('span', 'watch-name', name));
      const scanned = scanRows.get(item.symbol);
      if (scanned) {
        const sc = scanCopy(lang);
        if (scanned.status === 'ready') {
          const line = element('span', 'watch-scan');
          const found = scanned.result.mark;
          line.append(scanLine({ ...scanned.result, mark: null }, lang));
          if (found) {
            const badge = element('span', `mark-badge ${found.kind.startsWith('buy') ? 'is-buy' : 'is-sell'}${found.pending ? ' is-pending' : ''}`,
              `${markNames(lang)[found.kind]}${found.pending ? '?' : ''}`);
            badge.title = scanLine(scanned.result, lang);
            line.append(badge, element('span', 'watch-ago', lang === 'zh' ? `${found.barsAgo} 根前` : `${found.barsAgo} bars`));
          }
          button.append(line);
        } else {
          button.append(element('span', 'watch-scan', scanned.status === 'failed' ? sc.failed : sc.loading));
        }
      }
      button.addEventListener('click', () => {
        customSymbol.value = item.symbol;
        void loadLive(item.symbol);
      });
      watchItems.append(button);
    }
  }

  function quoteField(term: string, value: string): HTMLElement {
    const wrap = document.createElement('div');
    wrap.append(element('dt', undefined, term), element('dd', undefined, value));
    return wrap;
  }

  function renderHeadQuote(): void {
    const head = must<HTMLElement>('head-quote');
    head.replaceChildren();
    const lastBar = shownBars.at(-1);
    if (!lastBar) return;
    const quote = live && replayCount === null && lastQuote && Number.isFinite(lastQuote.last) ? lastQuote : null;
    const price = quote ? (quote.last as number) : lastBar.close;
    const previous = shownBars.at(-2)?.close;
    const percent = quote && Number.isFinite(quote.changePercent)
      ? (quote.changePercent as number)
      : previous ? ((lastBar.close - previous) / previous) * 100 : undefined;
    const tone = percent === undefined ? '' : toneClass(percent);
    head.append(element('strong', `head-price ${tone}`, formatPrice(price)));
    if (percent !== undefined) head.append(element('span', `head-change ${tone}`, formatPercent(percent)));
  }

  let watchOpen = false;

  function renderWatchToggle(): void {
    const toggle = must<HTMLButtonElement>('watch-toggle');
    desk.classList.toggle('is-watch-open', watchOpen);
    toggle.textContent = watchOpen ? '‹' : '›';
    toggle.setAttribute('aria-expanded', watchOpen ? 'true' : 'false');
    toggle.setAttribute('aria-label', lang === 'zh' ? (watchOpen ? '收起自选' : '展开自选') : (watchOpen ? 'Collapse watchlist' : 'Expand watchlist'));
  }

  function renderQuoteBoard(): void {
    const ui = text();
    quoteBoard.replaceChildren();
    if (!lastQuote || !live) {
      const empty = element('div', 'empty-quote');
      empty.append(element('p', 'meta', shownBars.length === 0 ? ui.emptyQuote : ui.teachingPrices));
      quoteBoard.append(empty);
      return;
    }
    const quote = lastQuote;
    const head = element('div', 'quote-head');
    const title = [quote.display, quote.name].filter(Boolean).join(' · ');
    head.append(element('strong', undefined, title));
    quoteBoard.append(head);
    if (Number.isFinite(quote.last)) {
      const last = element('div', `quote-last ${toneClass(quote.change)}`, formatPrice(quote.last as number));
      quoteBoard.append(last);
    }
    const grid = document.createElement('dl');
    grid.className = 'quote-grid';
    if (quote.change !== undefined && quote.changePercent !== undefined) {
      grid.append(quoteField(ui.fieldChange, `${formatChange(quote.change)}  ${formatPercent(quote.changePercent)}`));
    }
    if (quote.open !== undefined) grid.append(quoteField(ui.fieldOpen, formatPrice(quote.open)));
    if (quote.high !== undefined) grid.append(quoteField(ui.fieldHigh, formatPrice(quote.high)));
    if (quote.low !== undefined) grid.append(quoteField(ui.fieldLow, formatPrice(quote.low)));
    const close = quote.bars[quote.bars.length - 1]?.close;
    if (close !== undefined) grid.append(quoteField(ui.fieldClose, formatPrice(close)));
    if (quote.volume !== undefined) grid.append(quoteField(ui.fieldVolume, formatVolume(quote.volume)));
    if (quote.currency) grid.append(quoteField(ui.fieldCurrency, quote.currency));
    grid.append(quoteField(ui.fieldSource, sourceName(quote.source)));
    const stamp = lastBarClock(quote.bars[quote.bars.length - 1], quote.timeframe);
    if (stamp) {
      const dateField = quoteField(ui.fieldTime, stamp);
      dateField.className = 'quote-stamp';
      grid.append(dateField);
    }
    grid.append(quoteField(ui.fieldDelay, quote.delayed ? ui.delayedYes : ui.delayedUnknown));
    quoteBoard.append(grid);
  }

  function paint(announceSelection: boolean): void {
    renderBanner();
    const ui = text();
    const fixture = currentFixture();
    const hubs = activeHubs();
    const marks = activeMarks();
    const latest = hubs[hubs.length - 1];
    const reading = readingInput(latest);
    const blank = shownBars.length === 0;
    // With nothing drawn, the header names what was asked for rather than a teaching sample that is not on screen.
    studyTitle.textContent = live
      ? [live.symbol, lastQuote?.name ?? live.name].filter(Boolean).join(' · ')
      : blank ? customSymbol.value.trim().toUpperCase() || '—' : fixture.title[lang];
    desk.classList.toggle('is-blank', blank);
    stageReading.textContent = shownBars.length ? ui.stageReading(reading) : ui.emptyQuote;
    must<HTMLElement>('toolbar-context').textContent = `${timeframeWords(timeframe, ui)} · ${lang === 'zh' ? '价格结构研究' : 'Price structure research'}`;
    studyBlurb.textContent = live ? ui.liveBlurb : shownBars.length === 0 ? ui.emptyQuote : fixture.blurb[lang];
    renderProvenance();
    renderLegend();
    renderWatchlist();
    renderQuoteBoard();
    levelNote.textContent =
      shownBars.length === 0
        ? ''
        : level === 'bi'
          ? ui.levelNoteBi
          : level === 'super'
            ? ui.levelNoteSuper
            : analysis.segmentHubs.length === 0
              ? ui.levelNoteSegEmpty
              : ui.levelNoteSeg;
    structureCount.textContent =
      shownBars.length === 0
        ? ''
        : ui.counts(shownBars.length, analysis.bi.length, analysis.segments.length, hubs.length, marks.length);
    levelBi.textContent = `${ui.levelBi} ${analysis.biHubs.length}`;
    levelSeg.textContent = `${ui.levelSeg} ${analysis.segmentHubs.length}`;
    levelBi.setAttribute('aria-label', `${ui.levelBi} ${analysis.biHubs.length}. ${ui.tipLevelBi}`);
    levelSeg.setAttribute('aria-label', `${ui.levelSeg} ${analysis.segmentHubs.length}. ${ui.tipLevelSeg}`);
    levelSuper.textContent = `${ui.levelSuper} ${analysis.superHubs.length}`;
    levelSuper.setAttribute('aria-label', `${ui.levelSuper} ${analysis.superHubs.length}. ${ui.tipLevelSuper}`);
    layerAll.textContent = ui.showAll;
    layerNone.textContent = ui.hideAll;
    layerMa.textContent = ui.maLayer;
    const shown = shownTimeframe();
    for (const button of tfButtons) {
      const tf = button.dataset.tf;
      if (tf === 'D') button.textContent = ui.tfD;
      if (tf === 'W') button.textContent = ui.tfW;
      const allowed =
        tf === '5m' || tf === '15m' || tf === '30m' || tf === '1h' || tf === 'D' || tf === 'W'
          ? canSelectTimeframe(tf, live !== null)
          : false;
      button.setAttribute('aria-pressed', tf === shown ? 'true' : 'false');
      if (!allowed) {
        button.disabled = true;
        button.setAttribute('aria-disabled', 'true');
        button.title = ui.intradayDisabled;
      } else {
        button.disabled = false;
        button.removeAttribute('aria-disabled');
        button.removeAttribute('title');
      }
    }
    layerBi.setAttribute('aria-pressed', layers.bi ? 'true' : 'false');
    layerSeg.setAttribute('aria-pressed', layers.seg ? 'true' : 'false');
    layerZs.setAttribute('aria-pressed', layers.zs ? 'true' : 'false');
    layerBsp.setAttribute('aria-pressed', layers.bsp ? 'true' : 'false');
    renderTools();
    layerMa.setAttribute('aria-pressed', showMa ? 'true' : 'false');
    const higherChip = must<HTMLButtonElement>('layer-higher');
    const higherText = higherCopy(lang, higherTimeframe(shownTimeframe()));
    higherChip.textContent = higherText.chip;
    higherChip.title = higherText.tip;
    higherChip.disabled = higherTimeframe(shownTimeframe()) === null;
    higherChip.setAttribute('aria-pressed', showHigher ? 'true' : 'false');
    renderRules();
    levelBi.setAttribute('aria-pressed', level === 'bi' ? 'true' : 'false');
    levelSeg.setAttribute('aria-pressed', level === 'segment' ? 'true' : 'false');
    levelSuper.setAttribute('aria-pressed', level === 'super' ? 'true' : 'false');
    marketA.setAttribute('aria-pressed', market === 'ashare' ? 'true' : 'false');
    marketUs.setAttribute('aria-pressed', market === 'us' ? 'true' : 'false');
    chartHost.setAttribute('aria-label', ui.chartSummary(studyTitle.textContent || '', hubs.length));
    stage?.setAttribute('aria-label', lang === 'zh' ? '走势图' : 'Chart');
    chart.setLocale(lang === 'zh' ? 'zh-Hans' : 'en-US');
    const visible = applyLayerVisibility(layers, {
      bi: analysis.bi,
      segments: levelSegments(),
      hubs,
      marks,
    });
    chart.setSeries({
      bars: shownBars,
      bi: visible.bi,
      segments: visible.segments,
      fit: fitNext,
      ma: showMa
        ? MA_LINES.map((line) => ({ period: line.period, color: line.color, points: computeSma(shownBars, line.period) }))
        : [],
      volume: volumePoints(shownBars),
      macd: computeMacd(shownBars),
    });
    fitNext = false;
    const labelSet = labels();
    chart.setOverlay({
      hubs: visible.hubs,
      marks: visible.marks,
      selectedId,
      labels: labelSet,
      fontFamily: getComputedStyle(document.body).fontFamily || 'sans-serif',
      swings: structureSwingLabels(visible.bi, visible.segments, labelSet),
      frames: chartFrames(),
      ghosts: layers.bsp ? goneMarks() : [],
      ghostPrefix: lang === 'zh' ? '曾·' : 'was ',
    });
    renderState(latest, reading);
    renderResearch(latest);
    renderComparison();
    renderExtras();
    renderTrends();
    renderNested();
    renderStats();
    applyPalette();
    renderHeadQuote();
    renderWatchToggle();
    renderDockTabs();
    renderStatusStrip();
    renderFocus();
    overview.setData(shownBars, hubs.map((hub, index) => ({ startTime: hub.startTime, endTime: hub.endTime, zg: hub.zg, zd: hub.zd, latest: index === hubs.length - 1 })));
    renderList(hubs, marks);
    if (stage) stage.setAttribute('aria-busy', 'false');
    if (announceSelection) announce();
  }

  function renderRules(): void {
    const c = optionsCopy(lang);
    const press = (id: string, label: string, tip: string, on: boolean): void => {
      const button = must<HTMLButtonElement>(id);
      button.textContent = label;
      button.title = tip;
      button.setAttribute('aria-pressed', on ? 'true' : 'false');
    };
    must<HTMLElement>('rules-label').textContent = c.group;
    press('opt-bi-old', c.biOld, c.biModeTip, engineOptions.biMode === 'old');
    press('opt-bi-new', c.biNew, c.biModeTip, engineOptions.biMode === 'new');
    must<HTMLElement>('force-label').textContent = c.marksGroup;
    const chip = (label: string, tip: string, on: boolean, apply: () => void): HTMLButtonElement => {
      const button = element('button', 'chip', label) as HTMLButtonElement;
      button.type = 'button';
      button.title = tip;
      button.setAttribute('aria-pressed', on ? 'true' : 'false');
      button.addEventListener('click', apply);
      return button;
    };
    const structure = must<HTMLElement>('opt-flags-structure');
    const marksRow = must<HTMLElement>('opt-flags-marks');
    structure.replaceChildren();
    marksRow.replaceChildren();
    for (const { key } of ENGINE_FLAGS) {
      const button = chip(c.flags[key].label, c.flags[key].tip, engineOptions[key], () => setEngineOptions({ ...engineOptions, [key]: !engineOptions[key] }));
      button.id = `opt-${key}`;
      (STRUCTURE_FLAGS.includes(key) ? structure : marksRow).append(button);
    }
    must<HTMLElement>('opt-force').replaceChildren(
      ...FORCE_METRICS.map((metric) => chip(c.force[metric], c.forceTip, engineOptions.forceMetric === metric, () => setEngineOptions({ ...engineOptions, forceMetric: metric }))),
    );
  }

  function stopReplayTimer(): void {
    if (replayTimer !== null) window.clearInterval(replayTimer);
    replayTimer = null;
  }

  function setReplay(next: number | null): void {
    if (next === null) {
      stopReplayTimer();
      replayCount = null;
      replayNote = '';
      showBars(false);
      return;
    }
    const count = clampReplay(next, fullBars.length);
    if (count === replayCount) return;
    const before = analysis;
    const stepped = replayCount !== null && count === replayCount + 1;
    replayCount = count;
    showBars(false);
    replayNote = stepped ? replayLine(replayDelta(before, analysis), lang) : '';
    if (count >= fullBars.length) stopReplayTimer();
    renderTools();
    if (shownBars.length) chart.reveal(shownBars[Math.max(0, shownBars.length - 90)].time, shownBars[shownBars.length - 1].time);
  }

  function shareUrl(): string {
    const url = new URL(window.location.href);
    writeShare(url.searchParams, { timeframe: shownTimeframe(), level, layers, ma: showMa, higher: showHigher, options: engineOptions, lang });
    return url.toString();
  }

  function renderTools(): void {
    const c = replayCopy(lang);
    const replaying = replayCount !== null;
    const toggle = must<HTMLButtonElement>('replay-toggle');
    toggle.textContent = replaying ? c.exit : c.open;
    toggle.setAttribute('aria-pressed', replaying ? 'true' : 'false');
    toggle.disabled = fullBars.length === 0;
    must<HTMLElement>('replay-controls').hidden = !replaying;
    const range = must<HTMLInputElement>('replay-range');
    range.min = String(clampReplay(0, fullBars.length));
    range.max = String(fullBars.length);
    range.value = String(replayCount ?? fullBars.length);
    range.setAttribute('aria-label', c.open);
    const back = must<HTMLButtonElement>('replay-back');
    const forward = must<HTMLButtonElement>('replay-forward');
    back.setAttribute('aria-label', c.back);
    back.title = c.back;
    forward.setAttribute('aria-label', c.forward);
    forward.title = c.forward;
    back.disabled = !replaying || replayCount === clampReplay(0, fullBars.length);
    forward.disabled = !replaying || replayCount === fullBars.length;
    const play = must<HTMLButtonElement>('replay-play');
    play.textContent = replayTimer === null ? c.play : c.pause;
    play.setAttribute('aria-pressed', replayTimer === null ? 'false' : 'true');
    play.disabled = forward.disabled && replayTimer === null;
    must<HTMLElement>('replay-position').textContent = replaying ? c.position(replayCount ?? 0, fullBars.length) : '';
    must<HTMLElement>('replay-delta').textContent = replayNote;
    const share = must<HTMLButtonElement>('share-link');
    if (share.dataset.done !== '1') share.textContent = c.share;
    const csv = must<HTMLButtonElement>('export-csv');
    const json = must<HTMLButtonElement>('export-json');
    csv.textContent = c.csv;
    json.textContent = c.json;
    csv.disabled = json.disabled = shownBars.length === 0;
    try {
      const url = new URL(shareUrl());
      history.replaceState(history.state, '', `${url.pathname}${url.search}${url.hash}`);
    } catch {
      // Ignore if the history API is unavailable.
    }
  }

  function download(name: string, body: string, type: string): void {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([body], { type }));
    link.download = name;
    link.click();
    URL.revokeObjectURL(link.href);
  }

  function exportName(): string {
    return live ? live.symbol : currentFixture().id;
  }

  function setEngineOptions(next: EngineOptions): void {
    engineOptions = next;
    try {
      localStorage.setItem(ENGINE_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // A blocked store only loses the preference.
    }
    selectedId = null;
    useBars(rawBars, false);
  }

  function renderResearch(latest: Hub | undefined): void {
    const c = researchCopy(lang);
    const provisional = latest ? (level === 'bi'
      ? latest.memberIds.includes(analysis.bi.at(-1)?.id ?? '')
      : levelSegments().some(segment => latest.memberIds.includes(segment.id) && !segment.finished)) : false;
    const r = buildResearch(shownBars, latest, provisional);
    must<HTMLElement>('research-title').textContent = c.title;
    must<HTMLElement>('levels-title').textContent = c.levels;
    must<HTMLElement>('settings-label').textContent = c.tools;
    must<HTMLElement>('fit-recent').textContent = c.recent;
    const commentary = must<HTMLElement>('research-reading');
    commentary.replaceChildren(element('h3', 'assessment-headline', trendTitle(r.trend, lang)),
      element('p', 'assessment-copy', researchCommentary(r, lang)));
    const evidence = must<HTMLElement>('research-evidence');
    const evidenceButton = document.createElement('button');
    evidenceButton.type = 'button';
    evidenceButton.className = 'evidence-link';
    evidenceButton.textContent = `${c.observations} ↗`;
    evidenceButton.title = c.evidenceTip;
    evidenceButton.disabled = shownBars.length === 0;
    evidenceButton.addEventListener('click', () => {
      showMa = true;
      paint(false);
      if (shownBars.length) chart.reveal(shownBars[Math.max(0, shownBars.length - 21)].time, shownBars[shownBars.length - 1].time);
      focusChart();
    });
    const metrics = element('dl', 'research-metrics');
    metrics.append(quoteField(c.ma, r.ma20 === undefined ? c.missing : formatPrice(r.ma20)),
      quoteField(c.deviation, r.deviation === undefined ? c.missing : formatPercent(r.deviation)),
      quoteField(c.momentum, r.dif === undefined || r.dea === undefined ? c.missing : `${formatPrice(r.dif)} / ${formatPrice(r.dea)}`),
      quoteField(c.volume, r.volumeRatio === undefined ? c.noVolume : `${r.volumeRatio.toFixed(2)}×`));
    const method = document.createElement('details');
    method.className = 'calculation-note';
    method.append(element('summary', undefined, lang === 'zh' ? '计算口径与局限' : 'Definitions & limits'), element('p', 'meta', c.definition));
    evidence.replaceChildren(evidenceButton, metrics, method);
    const levels = must<HTMLElement>('research-levels');
    levels.replaceChildren();
    for (const item of r.levels) {
      const button = document.createElement('button');
      button.type = 'button';
      const id = item.kind;
      button.className = 'reference-level';
      button.setAttribute('aria-pressed', selectedLevel === id ? 'true' : 'false');
      button.title = c.levelTip;
      const title = element('span', 'reference-name', c.levelName[item.kind]);
      if (item.provisional) title.append(element('small', undefined, c.provisional));
      button.append(title, element('strong', 'reference-price', formatPrice(item.price)),
        element('span', 'reference-distance', `${levelPosition(item, lang)} ↗`));
      button.addEventListener('click', () => {
        const deselect = selectedLevel === id;
        selectedLevel = deselect ? null : id;
        chart.setReferenceLevel(deselect ? undefined : item.price);
        if (!deselect) chart.reveal(item.from, Math.max(item.to, shownBars.at(-1)?.time ?? item.to));
        renderResearch(latest);
        const updated = levels.querySelector<HTMLButtonElement>(`[aria-pressed="${!deselect}"]`);
        updated?.focus({ preventScroll: true });
        selectStatus.textContent = `${c.levelName[item.kind]} ${formatPrice(item.price)} · ${levelPosition(item, lang)}`;
        focusChart();
      });
      levels.append(button);
    }
    if (!r.levels.length) levels.append(element('p', 'meta', c.missing));
    must<HTMLElement>('levels-note').textContent = c.levelNote;
    const scenarios = must<HTMLElement>('research-scenarios');
    const scenario = scenarioText(r, lang);
    scenarios.replaceChildren();
    if (scenario) scenarios.append(element('h3', undefined, lang === 'zh' ? '观察条件' : 'Conditional tests'),
      element('p', 'range-assessment', rangeAssessment(r, lang)), element('p', 'scenario', scenario.upper), element('p', 'scenario', scenario.lower));
    must<HTMLElement>('research-limits').textContent = c.limits;
  }

  function renderComparison(): void {
    const c = researchCopy(lang);
    const ui = text();
    must<HTMLElement>('comparison-title').textContent = c.comparison;
    must<HTMLElement>('comparison-note').textContent = c.pairNote;
    const containers = [must<HTMLElement>('comparison-rows'), must<HTMLElement>('mobile-comparison')];
    for (const container of containers) {
      container.replaceChildren();
      if (container.id === 'mobile-comparison') container.append(element('h2', undefined, c.comparison));
      if (comparisonRows.length === 0) {
        container.append(element('p', 'meta', live ? c.pending : lang === 'zh' ? '周期对照仅用于公开行情。' : 'Comparison is available for public quotes.'));
      }
      for (const row of comparisonRows) {
        const block = element('div', 'comparison-row');
        const label = timeframeWords(row.timeframe, ui);
        if (row.status !== 'ready') {
          block.append(element('strong', undefined, label), element('span', 'meta', row.status === 'loading' ? c.pending : c.unavailable));
        } else {
          const r = buildResearch(row.quote.bars);
          const button = document.createElement('button');
          button.type = 'button';
          button.className = 'comparison-switch';
          button.textContent = `${label} ↗`;
          button.setAttribute('aria-label', `${label} · ${row.quote.display}`);
          button.addEventListener('click', () => {
            if (live) void loadLive(live.symbol, row.timeframe);
            setMobilePanel('chart');
          });
          block.append(button, element('strong', 'comparison-trend', trendTitle(r.trend, lang)),
            element('span', 'comparison-value', r.ma20 === undefined || r.deviation === undefined ? c.missing : `MA20 ${formatPrice(r.ma20)} · ${formatPercent(r.deviation)}`));
          const stamp = lastBarClock(row.quote.bars.at(-1), row.timeframe);
          block.append(element('span', 'comparison-source', `${sourceName(row.quote.source)} · ${ui.lastBar(stamp ?? '—')} · ${ui.notRealtime} · ${row.quote.delayed ? ui.delayedYes : ui.maybeDelayed}`));
        }
        container.append(block);
      }
      if (container.id === 'mobile-comparison') container.append(element('p', 'meta', c.pairNote));
    }
  }

  function readingInput(latest: Hub | undefined): ReadingInput {
    const input: ReadingInput = {};
    const lastBi = analysis.bi[analysis.bi.length - 1];
    const lastSeg = analysis.segments[analysis.segments.length - 1];
    const close = shownBars[shownBars.length - 1]?.close;
    if (lastBi) input.bi = { direction: lastBi.direction };
    if (lastSeg) input.seg = { direction: lastSeg.direction, finished: lastSeg.finished };
    if (latest && close !== undefined) {
      input.hub = {
        zd: formatPrice(latest.zd),
        zg: formatPrice(latest.zg),
        place: priceBand(close, latest.zd, latest.zg),
      };
    }
    return input;
  }

  function stateRow(term: string, value: string, sub?: string): HTMLElement {
    const row = element('div');
    row.append(element('dt', undefined, term));
    const detail = element('dd');
    detail.append(document.createTextNode(value));
    if (sub) detail.append(element('span', 'sub', sub));
    row.append(detail);
    return row;
  }

  function renderState(latest: Hub | undefined, reading: ReadingInput): void {
    const ui = text();
    const paragraph = element('p', 'reading', ui.reading(reading));
    const list = document.createElement('dl');
    list.className = 'state';
    const lastBi = analysis.bi[analysis.bi.length - 1];
    const lastSeg = analysis.segments[analysis.segments.length - 1];
    list.append(
      stateRow(
        ui.stateBi,
        lastBi ? `${lastBi.direction === 'up' ? ui.dirUp : ui.dirDown}，${ui.unconfirmed}` : ui.noneStruct,
        lastBi && analysis.bi.length > 1 ? ui.priorBi(analysis.bi.length - 1) : undefined,
      ),
    );
    list.append(
      stateRow(
        ui.stateSeg,
        lastSeg
          ? `${lastSeg.direction === 'up' ? ui.dirUp : ui.dirDown}，${lastSeg.finished ? ui.confirmed : ui.unconfirmed}`
          : ui.noneStruct,
      ),
    );
    if (!latest || !reading.hub) {
      const row = stateRow(ui.stateZs, ui.noneStruct, shownBars.length === 0 ? ui.emptyQuote : ui.noHubBody);
      row.classList.add('is-lead');
      list.append(row);
    } else {
      const placeText =
        reading.hub.place === 'above' ? ui.priceAbove : reading.hub.place === 'below' ? ui.priceBelow : ui.priceInside;
      const row = stateRow(
        ui.stateZs,
        `${ui.zg}\u00a0${reading.hub.zg}，${ui.zd}\u00a0${reading.hub.zd}`,
        `${placeText} · ${ui.status(latest.status, latest.extended, latest.level)} · ${formatDayRange(latest.startTime, latest.endTime)}`,
      );
      row.classList.add('is-lead');
      list.append(row);
    }
    list.append(
      stateRow(
        ui.stateCount,
        ui.counts(
          shownBars.length,
          analysis.bi.length,
          analysis.segments.length,
          activeHubs().length,
          activeMarks().length,
        ),
      ),
    );
    callout.replaceChildren(paragraph, list);
    callout.className = 'callout';
  }

  function renderList(hubs: Hub[], marks: Mark[]): void {
    const ui = text();
    const focused = document.activeElement instanceof HTMLElement ? document.activeElement.dataset.hubId : undefined;
    hubList.replaceChildren();
    if (hubs.length === 0) {
      const finished = levelSegments().filter((segment) => segment.finished).length;
      const reason = emptyHubReason({
        level,
        barCount: shownBars.length,
        strokeCount: analysis.bi.length,
        segmentCount: levelSegments().length,
        finishedSegments: finished,
        timeframe: shownTimeframe(),
      });
      const empty = element('div', 'empty-hub');
      empty.append(element('strong', undefined, ui.noHubTitle));
      const body =
        reason.kind === 'weekly-no-structure'
          ? ui.emptyWeekly(reason.bars, reason.strokes)
          : reason.kind === 'need-segments'
            ? ui.emptyNeedSeg(reason.segments, reason.finished)
            : ui.emptyNeedBi(reason.bars, reason.strokes);
      empty.append(element('p', 'meta', shownBars.length === 0 ? ui.emptyQuote : body));
      hubList.append(empty);
      return;
    }
    hubs.forEach((hub, index) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'hub-card';
      button.dataset.hubId = hub.id;
      if (hub.id === hubs[hubs.length - 1]?.id) button.classList.add('is-latest');
      if (hub.id === selectedId) button.classList.add('is-selected');
      button.setAttribute('aria-pressed', hub.id === selectedId ? 'true' : 'false');
      const title = element('div', 'row');
      title.append(element('strong', undefined, ui.hubTitle(hub.level, index + 1)));
      const tags: string[] = [];
      if (hub.id === hubs[hubs.length - 1]?.id) tags.push(ui.latestTag);
      if (hub.id === selectedId) tags.push(ui.selected);
      if (tags.length) title.append(element('span', undefined, tags.join(' · ')));
      const prices = element('div', 'prices');
      prices.append(element('span', 'edge', `${ui.zg} ${formatPrice(hub.zg)}`));
      prices.append(element('span', 'edge', `${ui.zd} ${formatPrice(hub.zd)}`));
      prices.append(element('span', 'extreme', `${ui.gg} ${formatPrice(hub.gg)}`));
      prices.append(element('span', 'extreme', `${ui.dd} ${formatPrice(hub.dd)}`));
      button.append(title, prices);
      button.append(element('div', 'meta', formatDayRange(hub.startTime, hub.endTime)));
      const status = [
        ui.status(hub.status, hub.extended, hub.level),
        hub.enterDirection === 'up' ? ui.enterUp : ui.enterDown,
      ].join(lang === 'zh' ? '，' : '. ');
      button.append(element('div', 'status-line', status));
      button.append(element('div', 'meta', ui.members(hub.memberIds.length, hub.level)));
      for (const mark of marks.filter((item) => item.hubId === hub.id)) {
        const markName = markNames(lang)[mark.kind];
        const pending = mark.pending ? ` · ${ui.unconfirmed}` : '';
        button.append(element('div', 'mark-line', `${markName}\u00a0${formatPrice(mark.price)} · ${formatDayNowrap(mark.time)}${pending}`));
        const basis = divergenceLine(mark, lang);
        if (basis) button.append(element('div', 'meta', basis));
      }
      const upgrade = activeUpgrades().find((item) => item.hubIds.includes(hub.id));
      if (upgrade) button.append(element('div', 'meta', upgradeLine(upgrade, formatPrice, lang)));
      button.addEventListener('click', () => {
        selectedId = selectedId === hub.id ? null : hub.id;
        if (selectedId && !layers.zs) layers = { ...layers, zs: true };
        paint(false);
        if (selectedId === hub.id) chart.reveal(hub.startTime, hub.endTime);
        announce();
      });
      hubList.append(button);
    });
    if (focused) hubList.querySelector<HTMLButtonElement>(`[data-hub-id="${CSS.escape(focused)}"]`)?.focus();
  }

  function announce(): void {
    const hub = activeHubs().find((item) => item.id === selectedId);
    selectStatus.textContent = hub ? text().selectedAnnounce(formatPrice(hub.zd), formatPrice(hub.zg)) : '';
  }

  function rememberQuote(quote: PublicQuote): void {
    watchCache.set(quote.display, {
      name: quote.name,
      last: quote.last,
      changePercent: quote.changePercent,
    });
  }

  async function loadLive(symbol: string, requestedTimeframe: Timeframe = timeframe, force = false): Promise<void> {
    const serial = ++requestSerial;
    if (stage) stage.setAttribute('aria-busy', 'true');
    notice = { kind: 'loading', symbol, timeframe: requestedTimeframe };
    comparisonRows = comparisonRows.map(row => row.status === 'loading' ? { timeframe: row.timeframe, status: 'unavailable' } : row);
    renderComparison();
    renderBanner();
    try {
      const mapped = mapSymbol(symbol);
      if (mapped.market === 'ashare' || mapped.market === 'us') market = mapped.market;
      const loaded = await loadQuoteCached(symbol, requestedTimeframe, { store: quoteStore, load: fetchPublicQuote, valid: usableQuote, force });
      const quote = loaded.quote;
      if (serial !== requestSerial) return;
      cacheInfo = loaded.cachedAt === undefined ? null : { cachedAt: loaded.cachedAt, stale: loaded.stale === true };
      if (!matchesQuote(quote, symbol, requestedTimeframe)) throw new Error(lang === 'zh' ? '行情周期或数据校验未通过。' : 'Quote interval or data validation failed.');
      timeframe = quote.timeframe;
      live = { symbol: quote.display, source: quote.source, name: quote.name };
      lastQuote = quote;
      failedSymbol = null;
      notice = { kind: 'none' };
      rememberQuote(quote);
      customSymbol.value = quote.display;
      persistDisplaySymbol(quote.display);
      comparisonRows = (['D', 'W'] as const).map(tf => ({ timeframe: tf, status: 'loading' }));
      useBars(quote.bars, true);
      void loadComparison(quote, cachedQuote, (row) => {
        comparisonRows = comparisonRows.map(previous => previous.timeframe === row.timeframe ? row : previous);
        renderComparison();
        if (row.status === 'ready' && row.timeframe === higherTimeframe(shownTimeframe()) && higherBars.length === 0) {
          higherBars = row.quote.bars;
          paint(false);
        }
      }, () => serial === requestSerial);
    } catch (error) {
      if (serial !== requestSerial) return;
      const reasons = error instanceof QuoteError ? error.reasons : [error instanceof Error ? error.message : 'failed'];
      const badSymbol = reasons.length === 1 && reasons[0] === 'symbol';
      failedSymbol = badSymbol ? null : symbol;
      notice = {
        kind: 'fail',
        headline: badSymbol ? 'bad' : 'quote',
        reasons: reasons.filter((reason) => reason !== 'symbol'),
      };
      if (shownBars.length === 0) {
        live = null;
        lastQuote = null;
      }
      paint(false);
    }
  }

  function focusChart(): void {
    setMobilePanel('chart');
    if (window.matchMedia('(max-width: 900px)').matches) chartHost.focus({ preventScroll: true });
  }

  function setMobilePanel(next: 'chart' | 'watch' | 'dock'): void {
    mobilePanel = next;
    desk.classList.toggle('is-drawer-watch', next === 'watch');
    desk.classList.toggle('is-drawer-dock', next === 'dock');
    tabChart.setAttribute('aria-pressed', next === 'chart' ? 'true' : 'false');
    tabWatch.setAttribute('aria-pressed', next === 'watch' ? 'true' : 'false');
    tabDock.setAttribute('aria-pressed', next === 'dock' ? 'true' : 'false');
  }

  for (const button of tfButtons) {
    button.addEventListener('click', () => {
      const next = button.dataset.tf;
      if (next !== '5m' && next !== '15m' && next !== '30m' && next !== '1h' && next !== 'D' && next !== 'W') return;
      if (button.disabled || !canSelectTimeframe(next, live !== null)) return;
      if (live) {
        void loadLive(live.symbol, next);
        return;
      }
      timeframe = next;
      useBars(rawBars, true);
    });
  }

  function setLayers(next: typeof layers): void {
    layers = next;
    paint(false);
  }
  fitAll.addEventListener('click', () => {
    chart.fitAll();
    must<HTMLDetailsElement>('chart-settings').open = false;
  });
  must<HTMLElement>('fit-recent').addEventListener('click', () => {
    chart.fitRecent(shownBars.length);
    must<HTMLDetailsElement>('chart-settings').open = false;
  });
  layerAll.addEventListener('click', () => setLayers({ bi: true, seg: true, zs: true, bsp: true }));
  layerNone.addEventListener('click', () => setLayers({ bi: false, seg: false, zs: false, bsp: false }));
  layerBi.addEventListener('click', () => setLayers({ ...layers, bi: !layers.bi }));
  layerSeg.addEventListener('click', () => setLayers({ ...layers, seg: !layers.seg }));
  layerZs.addEventListener('click', () => setLayers({ ...layers, zs: !layers.zs }));
  layerBsp.addEventListener('click', () => setLayers({ ...layers, bsp: !layers.bsp }));
  must<HTMLElement>('layer-ghost').addEventListener('click', () => {
    showGhosts = !showGhosts;
    paint(false);
  });
  must<HTMLElement>('export-summary').addEventListener('click', (event) => {
    const button = event.currentTarget as HTMLButtonElement;
    const body = structureSummary({ symbol: exportName(), timeframe: shownTimeframe(), level, bars: shownBars, analysis, options: engineOptions }, lang);
    const done = (): void => {
      button.dataset.done = '1';
      button.textContent = lang === 'zh' ? '摘要已复制' : 'Summary copied';
      window.setTimeout(() => {
        delete button.dataset.done;
        renderExtras();
      }, 1600);
    };
    const fallback = (): void => download(`${exportFileName(exportName(), shownTimeframe(), 'csv').replace(/\.csv$/, '')}.txt`, body, 'text/plain;charset=utf-8');
    if (navigator.clipboard) void navigator.clipboard.writeText(body).then(done, fallback);
    else fallback();
  });
  const importFile = must<HTMLInputElement>('import-file');
  must<HTMLElement>('import-csv').addEventListener('click', () => importFile.click());
  importFile.addEventListener('change', () => {
    const file = importFile.files?.[0];
    importFile.value = '';
    if (!file) return;
    void file.text().then((body) => {
      const { bars, skipped } = parseCsvBars(body);
      const zh = lang === 'zh';
      if (bars.length < 30) {
        window.alert(zh
          ? `读不出足够的 K 线（读到 ${bars.length} 根，跳过 ${skipped} 行）。需要日期、开、高、低、收五列，至少 30 根。`
          : `Not enough bars (${bars.length} read, ${skipped} rows skipped). Needs date, open, high, low, close and at least 30 bars.`);
        return;
      }
      try {
        analyze(bars, engineOptions);
      } catch {
        window.alert(zh ? '这份数据没通过校验，无法分析。' : 'This data failed validation.');
        return;
      }
      requestSerial += 1;
      comparisonRows = [];
      failedSymbol = null;
      notice = { kind: 'none' };
      imported = { name: file.name.replace(/\.[^.]+$/, ''), bars };
      must<HTMLDetailsElement>('tool-menu').open = false;
      adoptLesson(bars, true);
    });
  });
  layerMa.addEventListener('click', () => {
    showMa = !showMa;
    paint(false);
  });
  must<HTMLElement>('layer-higher').addEventListener('click', () => {
    showHigher = !showHigher;
    paint(false);
  });

  must<HTMLElement>('opt-bi-old').addEventListener('click', () => setEngineOptions({ ...engineOptions, biMode: 'old' }));
  must<HTMLElement>('opt-bi-new').addEventListener('click', () => setEngineOptions({ ...engineOptions, biMode: 'new' }));

  marketA.addEventListener('click', () => {
    market = 'ashare';
    paint(false);
  });
  marketUs.addEventListener('click', () => {
    market = 'us';
    paint(false);
  });

  quoteForm.addEventListener('submit', (event) => {
    event.preventDefault();
    const symbol = customSymbol.value.trim();
    if (!symbol) {
      notice = { kind: 'fail', headline: 'empty', reasons: [] };
      renderBanner();
      customSymbol.focus();
      return;
    }
    void loadLive(symbol, timeframe, true);
  });

  levelBi.addEventListener('click', () => {
    level = 'bi';
    chart.setReferenceLevel();
    selectedLevel = null;
    selectedId = null;
    paint(false);
  });
  levelSeg.addEventListener('click', () => {
    level = 'segment';
    chart.setReferenceLevel();
    selectedLevel = null;
    selectedId = null;
    paint(false);
  });
  levelSuper.addEventListener('click', () => {
    level = 'super';
    chart.setReferenceLevel();
    selectedLevel = null;
    selectedId = null;
    paint(false);
  });

  langButton.addEventListener('click', () => {
    lang = lang === 'zh' ? 'en' : 'zh';
    applyStaticCopy();
    paint(true);
  });

  const settings = must<HTMLDetailsElement>('chart-settings');
  /** Slide the popover left when it would run past the right edge of the window. */
  const keepSettingsInView = (): void => {
    const body = settings.querySelector<HTMLElement>('.settings-body');
    if (!body) return;
    body.style.translate = '';
    if (!settings.open) return;
    const over = body.getBoundingClientRect().right - (document.documentElement.clientWidth - 12);
    if (over > 0) body.style.translate = `${-over}px 0`;
  };
  settings.addEventListener('toggle', keepSettingsInView);
  window.addEventListener('resize', keepSettingsInView);
  document.addEventListener('click', (event) => {
    if (event.target instanceof Node && !settings.contains(event.target)) settings.open = false;
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && settings.open) {
      settings.open = false;
      must<HTMLElement>('settings-label').focus();
    }
  });
  methodsButton.addEventListener('click', () => {
    settings.open = false;
    renderMethods();
    dialog.showModal();
    methodsTitle.focus();
  });
  methodsClose.addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => must<HTMLElement>('settings-label').focus());
  dialog.addEventListener('click', (event) => {
    if (event.target === dialog) dialog.close();
  });

  document.querySelector<HTMLAnchorElement>('.skip')?.addEventListener('click', (event) => {
    event.preventDefault();
    setMobilePanel('dock');
    const heading = must<HTMLElement>('research-title');
    heading.tabIndex = -1;
    heading.focus();
  });
  tabChart.addEventListener('click', () => setMobilePanel('chart'));
  tabWatch.addEventListener('click', () => setMobilePanel(mobilePanel === 'watch' ? 'chart' : 'watch'));
  tabDock.addEventListener('click', () => setMobilePanel(mobilePanel === 'dock' ? 'chart' : 'dock'));

  must<HTMLElement>('replay-toggle').addEventListener('click', () => {
    setReplay(replayCount === null ? replayStart(fullBars.length) : null);
  });
  must<HTMLElement>('replay-back').addEventListener('click', () => {
    stopReplayTimer();
    if (replayCount !== null) setReplay(replayCount - 1);
  });
  must<HTMLElement>('replay-forward').addEventListener('click', () => {
    stopReplayTimer();
    if (replayCount !== null) setReplay(replayCount + 1);
  });
  must<HTMLInputElement>('replay-range').addEventListener('input', (event) => {
    stopReplayTimer();
    setReplay(Number((event.target as HTMLInputElement).value));
  });
  must<HTMLElement>('replay-play').addEventListener('click', () => {
    if (replayTimer !== null) {
      stopReplayTimer();
    } else if (replayCount !== null) {
      replayTimer = window.setInterval(() => {
        if (replayCount === null) stopReplayTimer();
        else setReplay(replayCount + 1);
      }, 500);
    }
    renderTools();
  });
  must<HTMLButtonElement>('share-link').addEventListener('click', (event) => {
    const button = event.currentTarget as HTMLButtonElement;
    const url = shareUrl();
    const done = (): void => {
      button.dataset.done = '1';
      button.textContent = replayCopy(lang).shared;
      window.setTimeout(() => {
        delete button.dataset.done;
        button.textContent = replayCopy(lang).share;
      }, 1600);
    };
    if (navigator.clipboard) void navigator.clipboard.writeText(url).then(done, () => window.prompt(replayCopy(lang).share, url));
    else window.prompt(replayCopy(lang).share, url);
  });
  must<HTMLElement>('export-csv').addEventListener('click', () => {
    download(exportFileName(exportName(), shownTimeframe(), 'csv'), exportCsv(analysis), 'text/csv;charset=utf-8');
  });
  must<HTMLElement>('export-json').addEventListener('click', () => {
    const meta = {
      symbol: exportName(),
      timeframe: shownTimeframe(),
      source: live ? live.source : 'lesson',
      bars: shownBars.length,
      firstBar: shownBars[0]?.time,
      lastBar: shownBars[shownBars.length - 1]?.time,
      options: engineOptions,
    };
    download(exportFileName(exportName(), shownTimeframe(), 'json'), exportJson(analysis, meta), 'application/json');
  });

  must<HTMLElement>('watch-toggle').addEventListener('click', () => {
    watchOpen = !watchOpen;
    renderWatchToggle();
  });
  const toggleFocus = (): void => {
    focus = !focus;
    renderFocus();
  };
  must<HTMLElement>('focus-toggle').addEventListener('click', toggleFocus);
  const toggleLinked = (): void => {
    if (higherTimeframe(shownTimeframe()) === null) return;
    linked = !linked;
    paint(false);
  };
  must<HTMLElement>('linked-toggle').addEventListener('click', toggleLinked);
  document.addEventListener('keydown', (event) => {
    const target = event.target as HTMLElement | null;
    if (event.ctrlKey || event.metaKey || event.altKey || target?.closest('input, textarea, select, [contenteditable]')) return;
    if (event.key === 'f' || event.key === 'F' || (event.key === 'Escape' && focus && !document.querySelector('dialog[open], details[open]'))) {
      event.preventDefault();
      toggleFocus();
    }
    if (event.key === 'l' || event.key === 'L') {
      event.preventDefault();
      toggleLinked();
    }
  });
  must<HTMLElement>('theme-toggle').addEventListener('click', () => {
    theme = theme === 'paper' ? 'ink' : 'paper';
    try {
      localStorage.setItem(THEME_KEY, theme);
    } catch { /* storage is optional */ }
    applyPalette();
  });
  must<HTMLElement>('palette-toggle').addEventListener('click', () => {
    paletteChoice = paletteApplied.startsWith('cn') ? 'intl' : 'cn';
    try {
      localStorage.setItem(PALETTE_KEY, paletteChoice);
    } catch { /* storage is optional */ }
    paint(false);
  });
  must<HTMLElement>('dock-tab-structure').addEventListener('click', () => {
    dockTab = 'structure';
    renderDockTabs();
  });
  must<HTMLElement>('dock-tab-quote').addEventListener('click', () => {
    dockTab = 'quote';
    renderDockTabs();
  });
  must<HTMLElement>('stats-run').addEventListener('click', () => {
    stats = markStats(walkForwardMarks(shownBars, level, engineOptions), shownBars);
    renderStats();
  });
  must<HTMLElement>('scan-run').addEventListener('click', () => {
    const serial = ++scanSerial;
    const symbols = WATCHLIST.filter((item) => market === 'other' || item.market === market).map((item) => item.symbol);
    const options = engineOptions;
    scanning = true;
    watchOpen = true;
    renderWatchToggle();
    scanRows.clear();
    void scanSymbols(symbols, async (symbol) => (await cachedQuote(symbol, 'D')).bars, (symbol, row) => {
      scanRows.set(symbol, row);
      renderWatchlist();
    }, options, () => serial === scanSerial).finally(() => {
      if (serial !== scanSerial) return;
      scanning = false;
      renderWatchlist();
    });
  });
  must<HTMLElement>('auto-refresh').addEventListener('click', () => {
    autoRefresh = !autoRefresh;
    renderWatchlist();
    if (autoRefresh) void refreshQuietly();
  });
  window.setInterval(() => {
    if (autoRefresh) void refreshQuietly();
  }, 60_000);

  const shared = readShare(window.location.search);
  if (shared.timeframe) timeframe = shared.timeframe;
  if (shared.level) level = shared.level;
  if (shared.layers) layers = shared.layers;
  if (shared.ma !== undefined) showMa = shared.ma;
  if (shared.higher !== undefined) showHigher = shared.higher;
  if (shared.options) engineOptions = shared.options;
  if (shared.lang) lang = shared.lang;

  const initialSymbol = bootSymbol();
  customSymbol.value = initialSymbol;
  applyStaticCopy();
  paint(false);
  void loadLive(initialSymbol);
}
