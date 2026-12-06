import { MARK_KINDS, type MarkKind } from '../engine/types.ts';
import type {
  IPrimitivePaneRenderer,
  IPrimitivePaneView,
  ISeriesApi,
  ISeriesPrimitive,
  PrimitiveHoveredItem,
  SeriesAttachedParameter,
  SeriesType,
  Time,
  UTCTimestamp,
} from 'lightweight-charts';

export interface DrawnHub {
  id: string;
  startTime: number;
  endTime: number;
  zg: number;
  zd: number;
  latest: boolean;
  selected: boolean;
}

export interface DrawnMark {
  time: number;
  price: number;
  /** Buy or sell word, placed beside the peak or valley. */
  label: string;
  /** Sell labels sit above a peak; buy labels sit below a valley. */
  anchor: 'above' | 'below';
  /** Provisional marks on the unconfirmed tail swing draw hollow and dashed. */
  pending?: boolean;
}

/** An outlined band drawn behind the hubs: an expanded hub, or a hub from a higher timeframe. */
export interface DrawnFrame {
  startTime: number;
  endTime: number;
  high: number;
  low: number;
  label: string;
  tone: 'upgrade' | 'higher';
}

interface MediaFrame {
  left: number;
  top: number;
  width: number;
  height: number;
  label: string;
  tone: DrawnFrame['tone'];
}

export interface ChartLabels {
  latest: string;
  selected: string;
  zg: string;
  zd: string;
  markNames: Record<MarkKind, string>;
  hub: string;
  stroke: string;
  segment: string;
}

interface MediaBox {
  id: string;
  left: number;
  top: number;
  width: number;
  height: number;
  latest: boolean;
  selected: boolean;
  zg: number;
  zd: number;
}

interface MediaMark {
  x: number;
  y: number;
  text: string;
  anchor: 'above' | 'below';
  tone?: 'mark' | 'swing';
  pending?: boolean;
}

const EMPTY_LABELS: ChartLabels = { latest: '', selected: '', zg: 'ZG', zd: 'ZD', markNames: Object.fromEntries(MARK_KINDS.map((kind) => [kind, ''])) as Record<MarkKind, string>, hub: '', stroke: '', segment: '' };

class HubRenderer implements IPrimitivePaneRenderer {
  private readonly host: HubPrimitive;

  constructor(host: HubPrimitive) {
    this.host = host;
  }

  drawBackground(target: Parameters<IPrimitivePaneRenderer['draw']>[0]): void {
    target.useBitmapCoordinateSpace((scope) => {
      const ctx = scope.context;
      ctx.font = `${Math.round(11 * scope.verticalPixelRatio)}px ${this.host.fontFamily}`;
      ctx.textBaseline = 'bottom';
      for (const frame of this.host.frameBoxes) {
        const left = Math.round(frame.left * scope.horizontalPixelRatio);
        const top = Math.round(frame.top * scope.verticalPixelRatio);
        const width = Math.max(1, Math.round(frame.width * scope.horizontalPixelRatio));
        const height = Math.max(1, Math.round(frame.height * scope.verticalPixelRatio));
        const higher = frame.tone === 'higher';
        ctx.fillStyle = higher ? `rgba(${this.host.ink}, 0.06)` : `rgba(${this.host.gold}, 0.04)`;
        ctx.fillRect(left, top, width, height);
        ctx.strokeStyle = higher ? `rgba(${this.host.ink}, 0.55)` : `rgba(${this.host.gold}, 0.6)`;
        ctx.setLineDash(higher ? [] : [2 * scope.horizontalPixelRatio, 3 * scope.horizontalPixelRatio]);
        ctx.lineWidth = Math.max(1, scope.verticalPixelRatio);
        ctx.strokeRect(left + 0.5, top + 0.5, Math.max(0, width - 1), Math.max(0, height - 1));
        ctx.setLineDash([]);
        if (frame.label && width > 40 * scope.horizontalPixelRatio && height > 16 * scope.verticalPixelRatio) {
          ctx.fillStyle = higher ? `rgba(${this.host.ink}, 0.9)` : `rgba(${this.host.gold}, 0.9)`;
          // A frame that starts left of the view keeps its label on screen.
          ctx.fillText(frame.label, Math.max(left, 0) + 6 * scope.horizontalPixelRatio, top + height - 4 * scope.verticalPixelRatio);
        }
      }
      for (const box of this.host.boxes) {
        const left = Math.round(box.left * scope.horizontalPixelRatio);
        const top = Math.round(box.top * scope.verticalPixelRatio);
        const width = Math.max(1, Math.round(box.width * scope.horizontalPixelRatio));
        const height = Math.max(1, Math.round(box.height * scope.verticalPixelRatio));
        ctx.fillStyle = box.selected ? `rgba(${this.host.gold}, 0.30)` : box.latest ? `rgba(${this.host.gold}, 0.20)` : `rgba(${this.host.ink}, 0.07)`;
        ctx.fillRect(left, top, width, height);
      }
    });
  }

  draw(target: Parameters<IPrimitivePaneRenderer['draw']>[0]): void {
    target.useBitmapCoordinateSpace((scope) => {
      const ctx = scope.context;
      const hx = scope.horizontalPixelRatio;
      const vx = scope.verticalPixelRatio;
      ctx.font = `${Math.round(13 * vx)}px ${this.host.fontFamily}`;
      ctx.textBaseline = 'top';
      for (const box of this.host.boxes) {
        const left = Math.round(box.left * hx);
        const top = Math.round(box.top * vx);
        const width = Math.max(1, Math.round(box.width * hx));
        const height = Math.max(1, Math.round(box.height * vx));
        // The band is a filled strip closed by two hairlines; only the edges that carry ZG and ZD are drawn.
        const strong = box.selected || box.latest;
        const edge = box.selected ? `rgb(${this.host.gold})` : box.latest ? `rgba(${this.host.gold}, 0.95)` : `rgba(${this.host.ink}, 0.32)`;
        ctx.fillStyle = edge;
        const hair = Math.max(1, Math.round(vx));
        ctx.fillRect(left, top, width, hair);
        ctx.fillRect(left, top + height - hair, width, hair);
        if (strong) ctx.fillRect(left, top, Math.max(2, Math.round(3 * hx)), height);
        const parts = [this.host.labels.hub, box.latest ? this.host.labels.latest : '', box.selected ? this.host.labels.selected : ''].filter(Boolean);
        const tag = parts.join(' · ');
        if (tag && strong && width > 60 * hx && height > 20 * vx) {
          ctx.font = `${Math.round(12 * vx)}px ${this.host.sealFont}`;
          ctx.fillStyle = `rgba(${this.host.gold}, 0.95)`;
          ctx.fillText(tag, left + 9 * hx, top + 5 * vx);
        }
        if (width > 88 * hx && strong) {
          ctx.font = `${Math.round(11 * vx)}px ${this.host.monoFont}`;
          const zg = `${this.host.labels.zg} ${box.zg.toFixed(2)}`;
          const zd = `${this.host.labels.zd} ${box.zd.toFixed(2)}`;
          ctx.fillStyle = `rgba(${this.host.gold}, 0.95)`;
          ctx.fillText(zg, left + width - ctx.measureText(zg).width - 6 * hx, top - 15 * vx);
          ctx.fillText(zd, left + width - ctx.measureText(zd).width - 6 * hx, top + height + 4 * vx);
        }
      }
      ctx.textBaseline = 'middle';
      for (const mark of this.host.markDots) {
        const x = Math.round(mark.x * hx);
        const y = Math.round(mark.y * vx);
        const swing = mark.tone === 'swing';
        // A buy/sell mark is drawn as a small seal: filled once confirmed, outlined while pending.
        const ink = swing ? `rgba(${this.host.ink}, 0.75)` : mark.anchor === 'below' ? this.host.upColor : this.host.downColor;
        ctx.font = swing
          ? `${Math.round(11 * vx)}px ${this.host.fontFamily}`
          : `600 ${Math.round(12 * vx)}px ${this.host.sealFont}`;
        const padX = (swing ? 5 : 6) * hx;
        const boxW = ctx.measureText(mark.text).width + padX * 2;
        const boxH = (swing ? 16 : 20) * vx;
        // A swing label that shares its extreme with a seal is pushed outward, so neither covers the other.
        const shared = swing && this.host.markDots.some((other) => other.tone === 'mark' && other.anchor === mark.anchor && Math.abs(other.x - mark.x) < 1);
        const gap = (shared ? 38 : 12) * vx;
        const boxX = Math.round(x - boxW / 2);
        const boxY = mark.anchor === 'below' ? y + gap : y - boxH - gap;
        ctx.strokeStyle = ink;
        ctx.lineWidth = Math.max(1, vx);
        ctx.beginPath();
        ctx.moveTo(x + 0.5, mark.anchor === 'below' ? y + 3 * vx : y - 3 * vx);
        ctx.lineTo(x + 0.5, mark.anchor === 'below' ? boxY : boxY + boxH);
        ctx.stroke();
        ctx.beginPath();
        ctx.roundRect(boxX + 0.5, boxY + 0.5, boxW, boxH, 2 * vx);
        if (swing) {
          ctx.fillStyle = `rgba(${this.host.paper}, 0.82)`;
          ctx.fill();
          ctx.setLineDash([3 * hx, 3 * hx]);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.fillStyle = `rgba(${this.host.ink}, 0.9)`;
        } else if (mark.pending) {
          ctx.fillStyle = `rgba(${this.host.paper}, 0.82)`;
          ctx.fill();
          ctx.setLineDash([3 * hx, 2 * hx]);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.fillStyle = ink;
        } else {
          ctx.fillStyle = ink;
          ctx.fill();
          ctx.fillStyle = '#fbf6ea';
        }
        ctx.fillText(mark.text, boxX + padX, boxY + boxH / 2 + vx);
      }
    });
  }
}

class HubPaneView implements IPrimitivePaneView {
  private readonly paneRenderer: HubRenderer;

  constructor(host: HubPrimitive) {
    this.paneRenderer = new HubRenderer(host);
  }

  zOrder(): 'normal' {
    return 'normal';
  }

  renderer(): IPrimitivePaneRenderer {
    return this.paneRenderer;
  }
}

/** Hub bands and quiet third-class labels. The band is the thing to see. */
export class HubPrimitive implements ISeriesPrimitive<Time> {
  boxes: MediaBox[] = [];
  markDots: MediaMark[] = [];
  frameBoxes: MediaFrame[] = [];
  labels: ChartLabels = EMPTY_LABELS;
  /** Theme colors as `r, g, b` triples, so each use sets its own opacity. */
  ink = '236, 230, 216';
  gold = '200, 164, 92';
  paper = '13, 12, 10';
  upColor = '#d9483b';
  downColor = '#3fa58a';
  sealFont = 'serif';
  monoFont = 'monospace';
  fontFamily = 'sans-serif';

  private hubs: DrawnHub[] = [];
  private marks: DrawnMark[] = [];
  private swings: DrawnMark[] = [];
  private frames: DrawnFrame[] = [];
  private chart: SeriesAttachedParameter<Time>['chart'] | null = null;
  private series: ISeriesApi<SeriesType, Time> | null = null;
  private requestUpdate: (() => void) | undefined;
  private readonly paneView = new HubPaneView(this);

  attached(param: SeriesAttachedParameter<Time>): void {
    this.chart = param.chart;
    this.series = param.series;
    this.requestUpdate = param.requestUpdate;
  }

  detached(): void {
    this.chart = null;
    this.series = null;
    this.requestUpdate = undefined;
  }

  setScene(hubs: DrawnHub[], marks: DrawnMark[], labels: ChartLabels, fontFamily: string, swings: DrawnMark[] = []): void {
    this.hubs = hubs;
    this.marks = marks;
    this.swings = swings;
    this.labels = labels;
    this.fontFamily = fontFamily;
    this.requestUpdate?.();
  }

  /** Redraw with the colors currently set on this primitive. */
  refresh(): void {
    this.requestUpdate?.();
  }

  setFrames(frames: DrawnFrame[]): void {
    this.frames = frames;
    this.requestUpdate?.();
  }

  updateAllViews(): void {
    const frameBoxes: MediaFrame[] = [];
    const boxes: MediaBox[] = [];
    const markDots: MediaMark[] = [];
    if (this.chart && this.series) {
      const scale = this.chart.timeScale();
      for (const frame of this.frames) {
        const x1 = scale.timeToCoordinate(frame.startTime as UTCTimestamp);
        const x2 = scale.timeToCoordinate(frame.endTime as UTCTimestamp);
        const yHigh = this.series.priceToCoordinate(frame.high);
        const yLow = this.series.priceToCoordinate(frame.low);
        if (x1 === null || x2 === null || yHigh === null || yLow === null) continue;
        frameBoxes.push({
          left: Math.min(x1, x2),
          top: Math.min(yHigh, yLow),
          width: Math.max(Math.abs(x2 - x1), 6),
          height: Math.max(Math.abs(yLow - yHigh), 4),
          label: frame.label,
          tone: frame.tone,
        });
      }
      for (const hub of this.hubs) {
        const x1 = scale.timeToCoordinate(hub.startTime as UTCTimestamp);
        const x2 = scale.timeToCoordinate(hub.endTime as UTCTimestamp);
        const yHigh = this.series.priceToCoordinate(hub.zg);
        const yLow = this.series.priceToCoordinate(hub.zd);
        if (x1 === null || x2 === null || yHigh === null || yLow === null) continue;
        boxes.push({
          id: hub.id,
          left: Math.min(x1, x2),
          top: Math.min(yHigh, yLow),
          width: Math.max(Math.abs(x2 - x1), 6),
          height: Math.max(Math.abs(yLow - yHigh), 4),
          latest: hub.latest,
          selected: hub.selected,
          zg: hub.zg,
          zd: hub.zd,
        });
      }
      for (const mark of this.marks) {
        const x = scale.timeToCoordinate(mark.time as UTCTimestamp);
        const y = this.series.priceToCoordinate(mark.price);
        if (x === null || y === null) continue;
        markDots.push({ x, y, text: mark.label, anchor: mark.anchor, tone: 'mark', pending: mark.pending });
      }
      for (const mark of this.swings) {
        const x = scale.timeToCoordinate(mark.time as UTCTimestamp);
        const y = this.series.priceToCoordinate(mark.price);
        if (x === null || y === null) continue;
        markDots.push({ x, y, text: mark.label, anchor: mark.anchor, tone: 'swing' });
      }
    }
    this.boxes = boxes;
    this.frameBoxes = frameBoxes;
    this.markDots = markDots;
  }

  paneViews(): readonly IPrimitivePaneView[] {
    return [this.paneView];
  }

  hitTest(x: number, y: number): PrimitiveHoveredItem | null {
    for (let i = this.boxes.length - 1; i >= 0; i -= 1) {
      const box = this.boxes[i];
      if (x >= box.left && x <= box.left + box.width && y >= box.top && y <= box.top + box.height) {
        return { externalId: box.id, cursorStyle: 'pointer', zOrder: 'normal' };
      }
    }
    return null;
  }
}
