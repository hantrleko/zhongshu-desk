import {
  CandlestickSeries,
  ColorType,
  CrosshairMode,
  HistogramSeries,
  LineSeries,
  LineStyle,
  createChart,
  type IChartApi,
  type IPaneApi,
  type ISeriesApi,
  type IPriceLine,
  type LineData,
  type Time,
  type UTCTimestamp,
} from 'lightweight-charts';
import type { MacdPoint } from '../data/indicators.ts';
import type { Bar, Bi, Hub, Mark, Segment } from '../engine/types.ts';
import { evidenceVisibleLogicalRange, markAnchor, markChartLabel, partitionLastSwing, recentVisibleLogicalRange } from '../ui/clarity.ts';
import { HubPrimitive, type ChartLabels, type DrawnFrame, type DrawnMark } from './hub-primitive.ts';

export interface MaLineInput {
  period: number;
  color: string;
  points: Array<{ time: number; value: number }>;
}

export interface ChartSeriesInput {
  bars: Bar[];
  bi: Bi[];
  segments: Segment[];
  fit: boolean;
  ma?: MaLineInput[];
  volume?: Array<{ time: number; value: number; up: boolean }>;
  macd?: MacdPoint[];
}

export interface ChartOverlayInput {
  hubs: Hub[];
  marks: Mark[];
  selectedId: string | null;
  labels: ChartLabels;
  fontFamily: string;
  swings?: DrawnMark[];
  frames?: DrawnFrame[];
  /** Marks that showed up while bars arrived and are gone now. Drawn dashed, with `ghostPrefix`. */
  ghosts?: Array<Pick<Mark, 'kind' | 'time' | 'price'>>;
  ghostPrefix?: string;
}

/** Marks that land on the same point share one label, e.g. a second and third class buy. */
function drawnMarks(marks: readonly Mark[], labels: ChartLabels): DrawnMark[] {
  const drawn: DrawnMark[] = [];
  for (const mark of marks) {
    const label = markChartLabel(mark.kind, labels.markNames);
    const anchor = markAnchor(mark.kind);
    const same = drawn.find((item) => item.time === mark.time && item.price === mark.price && item.anchor === anchor);
    if (same) {
      same.label = `${same.label}/${label}`;
      same.pending = same.pending || mark.pending;
      continue;
    }
    drawn.push({ time: mark.time, price: mark.price, label, anchor, pending: mark.pending });
  }
  return drawn;
}

function cssVar(name: string, fallback: string): string {
  const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return value || fallback;
}

function stamp(time: number): UTCTimestamp {
  return time as UTCTimestamp;
}

/** Keep price ticks at 2 decimals, but do not force that on volume scales. */
function formatAxisNumber(value: number): string {
  const abs = Math.abs(value);
  if (abs >= 1_000_000_000) return `${(value / 1_000_000_000).toFixed(2)}B`;
  if (abs >= 1_000_000) return `${(value / 1_000_000).toFixed(2)}M`;
  if (abs >= 10_000) return `${(value / 1_000).toFixed(1)}K`;
  return value.toFixed(2);
}


function linePoints(items: Array<{ startTime: number; endTime: number; startPrice: number; endPrice: number }>): LineData[] {
  if (items.length === 0) return [];
  const points: LineData[] = [{ time: stamp(items[0].startTime), value: items[0].startPrice }];
  for (const item of items) {
    const previous = points[points.length - 1];
    if (item.endTime <= Number(previous.time)) continue;
    points.push({ time: stamp(item.endTime), value: item.endPrice });
  }
  return points.length >= 2 ? points : [];
}

const UP = '#26c6b0';
const DOWN = '#ef5350';
const MACD = '#ece6d8';
const SIGNAL = '#c8a45c';

/**
 * The chart pane. The TradingView attribution logo is off because the page footer
 * carries the required link to tradingview.com and the Lightweight Charts notice.
 * This is not the TradingView Charting Library.
 */
export class DeskChart {
  private readonly chart: IChartApi;
  private readonly candles: ISeriesApi<'Candlestick'>;
  private readonly segments: ISeriesApi<'Line'>;
  private readonly openSegments: ISeriesApi<'Line'>;
  private readonly strokes: ISeriesApi<'Line'>;
  private readonly openStrokes: ISeriesApi<'Line'>;
  private readonly maSeries: Map<number, ISeriesApi<'Line'>> = new Map();
  private readonly hubs: HubPrimitive;
  private volume: ISeriesApi<'Histogram'> | null = null;
  private macdHist: ISeriesApi<'Histogram'> | null = null;
  private macdLine: ISeriesApi<'Line'> | null = null;
  private macdSignal: ISeriesApi<'Line'> | null = null;
  private token = '';
  private lineToken = '';
  private referenceLine: IPriceLine | null = null;
  private barTimes: number[] = [];
  private barCloses: number[] = [];
  private up = UP;
  private down = DOWN;
  private readonly paneLabels: HTMLElement[] = [];
  private readonly container: HTMLElement;
  private maLegend: Array<{ period: number; color: string }> = [];

  constructor(container: HTMLElement, onSelect: (id: string) => void) {
    this.container = container;
    const bg = cssVar('--bg', '#07080a');
    const text = cssVar('--text', '#e8eaed');
    const grid = cssVar('--grid', '#161a20');
    const line = cssVar('--line', '#1c2128');
    const up = cssVar('--up', UP);
    const down = cssVar('--down', DOWN);
    this.up = up;
    this.down = down;
    const stroke = '#ece6d8';
    const segment = '#c8a45c';
    const font = cssVar('--sans', 'sans-serif');

    this.chart = createChart(container, {
      autoSize: true,
      layout: {
        background: { type: ColorType.Solid, color: bg },
        textColor: text,
        fontFamily: font,
        fontSize: 11,
        attributionLogo: false,
        panes: { separatorColor: line, separatorHoverColor: '#3a362d', enableResize: true },
      },
      grid: {
        vertLines: { visible: false },
        horzLines: { color: grid },
      },
      rightPriceScale: { minimumWidth: 76, borderColor: line, scaleMargins: { top: 0.08, bottom: 0.08 } },
      timeScale: { borderColor: line, rightOffset: 8, barSpacing: 12, minBarSpacing: 4 },
      crosshair: {
        mode: CrosshairMode.Normal,
        vertLine: { color: '#6f6858', width: 1, style: LineStyle.Dotted, labelBackgroundColor: '#2a2823' },
        horzLine: { color: '#6f6858', width: 1, style: LineStyle.Dotted, labelBackgroundColor: '#2a2823' },
      },
      localization: { priceFormatter: formatAxisNumber },
    });

    new ResizeObserver(() => this.placePaneLabels()).observe(container);
    this.candles = this.chart.addSeries(CandlestickSeries, {
      ...this.candleColors(),
      borderVisible: true,
      priceLineColor: '#6f6858',
    });
    this.hubs = new HubPrimitive();
    this.hubs.upColor = up;
    this.hubs.downColor = down;
    this.hubs.sealFont = cssVar('--serif', 'serif');
    this.hubs.monoFont = cssVar('--mono', 'monospace');
    this.candles.attachPrimitive(this.hubs);
    this.segments = this.chart.addSeries(LineSeries, {
      color: segment,
      lineWidth: 3,
      lineStyle: LineStyle.Solid,
      priceLineVisible: false,
      lastValueVisible: false,
      crosshairMarkerVisible: false,
    });
    this.openSegments = this.chart.addSeries(LineSeries, {
      color: 'rgba(200, 164, 92, 0.7)',
      lineWidth: 2,
      lineStyle: LineStyle.Dashed,
      priceLineVisible: false,
      lastValueVisible: false,
      crosshairMarkerVisible: false,
    });
    this.strokes = this.chart.addSeries(LineSeries, {
      color: stroke,
      lineWidth: 2,
      priceLineVisible: false,
      lastValueVisible: false,
      crosshairMarkerVisible: false,
    });
    this.openStrokes = this.chart.addSeries(LineSeries, {
      color: 'rgba(236, 230, 216, 0.75)',
      lineWidth: 2,
      lineStyle: LineStyle.Dashed,
      priceLineVisible: false,
      lastValueVisible: false,
      crosshairMarkerVisible: false,
    });

    this.chart.subscribeClick((param) => {
      const id = param.hoveredInfo?.objectId ?? param.hoveredObjectId;
      if (typeof id === 'string') onSelect(id);
    });
  }

  setReferenceLevel(price?: number): void {
    if (this.referenceLine) this.candles.removePriceLine(this.referenceLine);
    this.referenceLine = null;
    if (price !== undefined && Number.isFinite(price)) {
      this.referenceLine = this.candles.createPriceLine({
        price, color: `rgb(${cssVar('--gold-rgb', '200, 164, 92')})`, lineWidth: 1, lineStyle: LineStyle.Dashed,
        axisLabelVisible: true, title: '',
      });
    }
  }

  /** Report the visible bar range, as logical indexes, whenever the reader scrolls or zooms. */
  onVisibleRange(listener: (from: number, to: number) => void): void {
    this.chart.timeScale().subscribeVisibleLogicalRangeChange((range) => {
      if (range) listener(range.from, range.to);
    });
  }

  /** Report the bar time under the reader's own crosshair, or null when it leaves the chart. */
  onCrosshair(listener: (time: number | null) => void): void {
    this.chart.subscribeCrosshairMove((param) => {
      if (!param.sourceEvent && param.time !== undefined) return;
      listener(typeof param.time === 'number' ? param.time : null);
    });
  }

  /** Put the crosshair on the bar that covers `time`, scrolling there when it is off screen. */
  pointAt(time: number | null): void {
    if (time === null || this.barTimes.length === 0) {
      this.chart.clearCrosshairPosition();
      return;
    }
    let index = -1;
    for (let i = 0; i < this.barTimes.length && this.barTimes[i] <= time; i += 1) index = i;
    if (index < 0) {
      this.chart.clearCrosshairPosition();
      return;
    }
    const range = this.chart.timeScale().getVisibleLogicalRange();
    if (range && (index < range.from || index > range.to)) this.centerOn(index);
    this.chart.setCrosshairPosition(this.barCloses[index], this.barTimes[index] as UTCTimestamp, this.candles);
  }

  /** Keep the current zoom and move the view so that `index` sits in its middle. */
  centerOn(index: number): void {
    const scale = this.chart.timeScale();
    const range = scale.getVisibleLogicalRange();
    if (!range) return;
    const half = (range.to - range.from) / 2;
    scale.setVisibleLogicalRange({ from: index - half, to: index + half });
  }

  fitRecent(barCount: number): void {
    const range = recentVisibleLogicalRange(barCount);
    if (range) this.chart.timeScale().setVisibleLogicalRange(range);
  }

  setLocale(locale: string): void {
    this.chart.applyOptions({
      localization: { locale, priceFormatter: formatAxisNumber },
    });
  }

  setSeries(input: ChartSeriesInput): void {
    const last = input.bars[input.bars.length - 1];
    const token = `${input.bars.length}:${input.bars[0]?.time ?? 0}:${last?.time ?? 0}:${last?.close ?? 0}`;
    const changed = token !== this.token;
    if (changed) {
      this.token = token;
      this.barTimes = input.bars.map(bar => bar.time);
      this.barCloses = input.bars.map(bar => bar.close);
      this.candles.setData(
        input.bars.map((bar) => ({
          time: stamp(bar.time),
          open: bar.open,
          high: bar.high,
          low: bar.low,
          close: bar.close,
        })),
      );
    }
    const finishedCount = input.segments.filter((item) => item.finished).length;
    const parts = partitionLastSwing(input.bi);
    const lineToken = `${token}|bi:${parts.confirmed.length}:${parts.unconfirmed.length}|seg:${input.segments.length}:${finishedCount}`;
    if (lineToken !== this.lineToken) {
      this.lineToken = lineToken;
      this.strokes.setData(linePoints(parts.confirmed));
      this.openStrokes.setData(linePoints(parts.unconfirmed));
      this.segments.setData(linePoints(input.segments.filter((item) => item.finished)));
      this.openSegments.setData(linePoints(input.segments.filter((item) => !item.finished)));
    }
    this.syncMa(input.ma ?? []);
    this.maLegend = (input.ma ?? []).map((line) => ({ period: line.period, color: line.color }));
    this.syncPanes(input.volume ?? [], input.macd ?? []);
    requestAnimationFrame(() => this.placePaneLabels());
    if (input.fit && input.bars.length > 0) {
      const range = recentVisibleLogicalRange(input.bars.length);
      if (range) {
        try {
          this.chart.timeScale().setVisibleLogicalRange(range);
        } catch {
          // A rejected range is left as the chart drew it.
        }
      }
    }
  }

  setOverlay(input: ChartOverlayInput): void {
    const latestId = input.hubs[input.hubs.length - 1]?.id ?? null;
    const swings = input.swings ?? [];
    this.hubs.setFrames(input.frames ?? []);
    this.hubs.setScene(
      input.hubs.map((hub) => ({
        id: hub.id,
        startTime: hub.startTime,
        endTime: hub.endTime,
        zg: hub.zg,
        zd: hub.zd,
        latest: hub.id === latestId,
        selected: hub.id === input.selectedId,
      })),
      [
        ...drawnMarks(input.marks, input.labels),
        ...(input.ghosts ?? []).map((ghost) => ({
          time: ghost.time,
          price: ghost.price,
          label: `${input.ghostPrefix ?? ''}${markChartLabel(ghost.kind, input.labels.markNames)}`,
          anchor: markAnchor(ghost.kind),
          pending: true,
        })),
      ],
      input.labels,
      input.fontFamily,
      swings,
    );
  }

  reveal(startTime: number, endTime: number): void {
    const range = evidenceVisibleLogicalRange(this.barTimes, startTime, endTime);
    if (!range) return;
    try {
      this.chart.timeScale().setVisibleLogicalRange(range);
    } catch {
      // A range outside the series is left as the chart drew it.
    }
  }

  /** Show the bars that cover `startTime`..`endTime`, never fewer than `minBars`. Used by the linked pane. */
  showSpan(startTime: number, endTime: number, minBars = 24): void {
    const times = this.barTimes;
    if (times.length === 0) return;
    let from = 0;
    while (from < times.length - 1 && times[from + 1] <= startTime) from += 1;
    let to = from;
    while (to < times.length - 1 && times[to] < endTime) to += 1;
    const short = minBars - (to - from);
    if (short > 0) {
      from -= short / 2;
      to += short / 2;
    }
    try {
      this.chart.timeScale().setVisibleLogicalRange({ from: from - 0.5, to: to + 0.5 });
    } catch {
      // Left as drawn.
    }
  }

  /** Show the full history. Distinct from the layer “show all” chip. */
  fitAll(): void {
    this.chart.timeScale().fitContent();
  }

  /** Re-read every color from CSS, after the theme or the up/down convention is switched. */
  setPalette(): void {
    this.up = cssVar('--up', UP);
    this.down = cssVar('--down', DOWN);
    const bg = cssVar('--bg', '#0d0c0a');
    const line = cssVar('--line', '#2a2823');
    const ink = cssVar('--ink-rgb', '236, 230, 216');
    const gold = cssVar('--gold-rgb', '200, 164, 92');
    const faint = cssVar('--faint', '#6f6858');
    const tag = cssVar('--line-strong', '#3a362d');
    this.chart.applyOptions({
      layout: { background: { type: ColorType.Solid, color: bg }, textColor: cssVar('--text', '#ece6d8'), panes: { separatorColor: line, separatorHoverColor: tag } },
      grid: { horzLines: { color: cssVar('--grid', '#1a1916') } },
      rightPriceScale: { borderColor: line },
      timeScale: { borderColor: line },
      crosshair: { vertLine: { color: faint, labelBackgroundColor: tag }, horzLine: { color: faint, labelBackgroundColor: tag } },
    });
    this.candles.applyOptions({ ...this.candleColors(), priceLineColor: faint });
    this.strokes.applyOptions({ color: `rgb(${ink})` });
    this.openStrokes.applyOptions({ color: `rgba(${ink}, 0.75)` });
    this.segments.applyOptions({ color: `rgb(${gold})` });
    this.openSegments.applyOptions({ color: `rgba(${gold}, 0.7)` });
    this.macdLine?.applyOptions({ color: `rgb(${ink})` });
    this.macdSignal?.applyOptions({ color: `rgb(${gold})` });
    this.hubs.upColor = this.up;
    this.hubs.downColor = this.down;
    this.hubs.ink = ink;
    this.hubs.gold = gold;
    this.hubs.paper = cssVar('--paper-rgb', '13, 12, 10');
    this.hubs.refresh();
    this.placePaneLabels();
  }

  /** Rising bars are hollow and falling bars solid, so direction reads without relying on hue alone. */
  private candleColors(): { upColor: string; downColor: string; borderUpColor: string; borderDownColor: string; wickUpColor: string; wickDownColor: string } {
    const bg = cssVar('--bg', '#0d0c0a');
    return {
      upColor: bg, downColor: `${this.down}cc`, borderUpColor: this.up, borderDownColor: `${this.down}cc`, wickUpColor: this.up, wickDownColor: `${this.down}cc`,
    };
  }

  /** Name each pane in its top-left corner, so the price axis only carries prices. */
  private placePaneLabels(): void {
    const panes = this.chart.panes();
    const names: Array<Array<{ text: string; color: string }>> = [this.maLegend.map((line) => ({ text: `MA${line.period}`, color: line.color }))];
    if (this.volume) names.push([{ text: 'VOL', color: '#9a9384' }]);
    if (this.macdHist) names.push([{ text: 'MACD(12,26,9)', color: '#9a9384' }, { text: 'DIF', color: `rgb(${cssVar('--ink-rgb', '236, 230, 216')})` }, { text: 'DEA', color: `rgb(${cssVar('--gold-rgb', '200, 164, 92')})` }]);
    const origin = this.container.getBoundingClientRect();
    names.forEach((parts, index) => {
      let label = this.paneLabels[index];
      if (!label) {
        label = document.createElement('div');
        label.className = 'pane-label';
        label.setAttribute('aria-hidden', 'true');
        this.container.append(label);
        this.paneLabels[index] = label;
      }
      const pane = panes[index]?.getHTMLElement();
      label.hidden = !pane || parts.length === 0;
      if (!pane) return;
      label.style.top = `${Math.round(pane.getBoundingClientRect().top - origin.top) + 4}px`;
      label.replaceChildren(...parts.map((part) => {
        const span = document.createElement('span');
        span.textContent = part.text;
        span.style.color = part.color;
        return span;
      }));
    });
    for (let index = names.length; index < this.paneLabels.length; index += 1) this.paneLabels[index].hidden = true;
  }

  private syncMa(lines: MaLineInput[]): void {
    const keep = new Set(lines.map((line) => line.period));
    for (const [period, series] of this.maSeries) {
      if (keep.has(period)) continue;
      this.chart.removeSeries(series);
      this.maSeries.delete(period);
    }
    for (const line of lines) {
      let series = this.maSeries.get(line.period);
      if (!series) {
        series = this.chart.addSeries(LineSeries, {
          color: line.color,
          lineWidth: 1,
          priceLineVisible: false,
          lastValueVisible: false,
          crosshairMarkerVisible: false,
        });
        this.maSeries.set(line.period, series);
      } else {
        series.applyOptions({ color: line.color });
      }
      series.setData(line.points.map((point) => ({ time: stamp(point.time), value: point.value })));
    }
  }

  private syncPanes(
    volume: Array<{ time: number; value: number; up: boolean }>,
    macd: MacdPoint[],
  ): void {
    this.ensureSubPanes(volume.length > 0, macd.length > 0);
    if (this.volume) {
      this.volume.setData(
        volume.map((point) => ({
          time: stamp(point.time),
          value: point.value,
          color: `${point.up ? this.up : this.down}66`,
        })),
      );
    }
    if (this.macdHist && this.macdLine && this.macdSignal) {
      this.macdHist.setData(
        macd.map((point) => ({
          time: stamp(point.time),
          value: point.histogram,
          color: `${point.histogram >= 0 ? this.up : this.down}99`,
        })),
      );
      this.macdLine.setData(macd.map((point) => ({ time: stamp(point.time), value: point.macd })));
      this.macdSignal.setData(macd.map((point) => ({ time: stamp(point.time), value: point.signal })));
    }
    this.layoutPanes(volume.length > 0, macd.length > 0);
  }

  private ensureSubPanes(wantVolume: boolean, wantMacd: boolean): void {
    if (wantVolume && !this.volume) {
      this.volume = this.chart.addSeries(
        HistogramSeries,
        {
          priceFormat: { type: 'volume' },
          priceLineVisible: false,
          lastValueVisible: false,
        },
        1,
      );
    }
    if (!wantVolume && this.volume) {
      this.chart.removeSeries(this.volume);
      this.volume = null;
    }
    if (wantMacd && !this.macdHist) {
      const paneIndex = this.chart.panes().length > 1 && this.volume ? 2 : 1;
      this.macdHist = this.chart.addSeries(
        HistogramSeries,
        { priceLineVisible: false, lastValueVisible: false },
        paneIndex,
      );
      this.macdLine = this.chart.addSeries(
        LineSeries,
        { color: MACD, lineWidth: 1, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false },
        paneIndex,
      );
      this.macdSignal = this.chart.addSeries(
        LineSeries,
        { color: SIGNAL, lineWidth: 1, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false },
        paneIndex,
      );
    }
    if (!wantMacd && this.macdHist) {
      this.chart.removeSeries(this.macdHist);
      if (this.macdLine) this.chart.removeSeries(this.macdLine);
      if (this.macdSignal) this.chart.removeSeries(this.macdSignal);
      this.macdHist = null;
      this.macdLine = null;
      this.macdSignal = null;
    }
  }

  private layoutPanes(hasVolume: boolean, hasMacd: boolean): void {
    const panes = this.chart.panes();
    const main: IPaneApi<Time> | undefined = panes[0];
    if (!main) return;
    if (!hasVolume && !hasMacd) {
      main.setStretchFactor(1);
      return;
    }
    main.setStretchFactor(4.8);
    let index = 1;
    if (hasVolume && panes[index]) {
      panes[index].setStretchFactor(0.55);
      index += 1;
    }
    if (hasMacd && panes[index]) panes[index].setStretchFactor(0.65);
  }
}

export function structureSwingLabels(
  bi: readonly Bi[],
  segments: readonly Segment[],
  labels: Pick<ChartLabels, 'stroke' | 'segment'>,
): DrawnMark[] {
  const marks: DrawnMark[] = [];
  const lastBi = bi[bi.length - 1];
  if (lastBi && labels.stroke) {
    marks.push({
      time: lastBi.endTime,
      price: lastBi.endPrice,
      label: labels.stroke,
      anchor: lastBi.direction === 'up' ? 'above' : 'below',
    });
  }
  const lastSeg = segments[segments.length - 1];
  if (lastSeg && labels.segment) {
    const same = marks.find((mark) => mark.time === lastSeg.endTime && mark.price === lastSeg.endPrice);
    if (same) same.label = `${same.label} / ${labels.segment}`;
    else {
      marks.push({
        time: lastSeg.endTime,
        price: lastSeg.endPrice,
        label: labels.segment,
        anchor: lastSeg.direction === 'up' ? 'above' : 'below',
      });
    }
  }
  return marks;
}
