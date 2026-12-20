/** One hub as the overview strip needs it: where it sits in time and its ZD–ZG band. */
export interface OverviewHub {
  startTime: number;
  endTime: number;
  zg: number;
  zd: number;
  latest: boolean;
}

/** Bar index of the first bar at or after `time`; the last bar when `time` is past the end. */
export function indexAtTime(times: readonly number[], time: number): number {
  let low = 0;
  let high = times.length - 1;
  while (low < high) {
    const mid = (low + high) >> 1;
    if (times[mid] < time) low = mid + 1;
    else high = mid;
  }
  return Math.max(0, low);
}

/** Map a pointer position across the strip to a bar index, clamped to the history. */
export function indexAtFraction(fraction: number, barCount: number): number {
  if (barCount <= 0) return 0;
  return Math.min(barCount - 1, Math.max(0, Math.round(fraction * (barCount - 1))));
}

function cssVar(name: string, fallback: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback;
}

/**
 * A strip under the chart that shows the whole loaded history at once: the closing line,
 * every hub as a band, and the window the main chart is showing. Dragging it moves the chart.
 */
export class Overview {
  private readonly canvas: HTMLCanvasElement;
  private closes: number[] = [];
  private times: number[] = [];
  private hubs: OverviewHub[] = [];
  private from = 0;
  private to = 0;

  constructor(host: HTMLElement, onSeek: (index: number) => void) {
    this.canvas = document.createElement('canvas');
    host.append(this.canvas);
    new ResizeObserver(() => this.draw()).observe(host);
    const seek = (event: PointerEvent): void => {
      const box = this.canvas.getBoundingClientRect();
      if (box.width <= 0 || this.closes.length === 0) return;
      onSeek(indexAtFraction((event.clientX - box.left) / box.width, this.closes.length));
    };
    this.canvas.addEventListener('pointerdown', (event) => {
      this.canvas.setPointerCapture(event.pointerId);
      seek(event);
    });
    this.canvas.addEventListener('pointermove', (event) => {
      if (this.canvas.hasPointerCapture(event.pointerId)) seek(event);
    });
  }

  setData(bars: ReadonlyArray<{ time: number; close: number }>, hubs: OverviewHub[]): void {
    this.closes = bars.map((bar) => bar.close);
    this.times = bars.map((bar) => bar.time);
    this.hubs = hubs;
    this.draw();
  }

  /** The bar range the main chart shows, as logical indexes; values outside the history are clamped when drawn. */
  setWindow(from: number, to: number): void {
    this.from = from;
    this.to = to;
    this.draw();
  }

  draw(): void {
    const ratio = window.devicePixelRatio || 1;
    const width = this.canvas.clientWidth;
    const height = this.canvas.clientHeight;
    if (width <= 0 || height <= 0) return;
    if (this.canvas.width !== Math.round(width * ratio) || this.canvas.height !== Math.round(height * ratio)) {
      this.canvas.width = Math.round(width * ratio);
      this.canvas.height = Math.round(height * ratio);
    }
    const ctx = this.canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.clearRect(0, 0, width, height);
    const count = this.closes.length;
    if (count < 2) return;
    const ink = cssVar('--ink-rgb', '236, 230, 216');
    const gold = cssVar('--gold-rgb', '200, 164, 92');
    let low = Infinity;
    let high = -Infinity;
    for (const close of this.closes) {
      if (close < low) low = close;
      if (close > high) high = close;
    }
    for (const hub of this.hubs) {
      low = Math.min(low, hub.zd);
      high = Math.max(high, hub.zg);
    }
    // Years of history span several multiples of price; a log scale keeps the early part readable.
    const scale = (price: number): number => (low > 0 ? Math.log(price) : price);
    const base = scale(low);
    const span = scale(high) - base || 1;
    const pad = 5;
    const x = (index: number): number => (index / (count - 1)) * width;
    const y = (price: number): number => pad + (1 - (scale(price) - base) / span) * (height - pad * 2);

    for (const hub of this.hubs) {
      const left = x(indexAtTime(this.times, hub.startTime));
      const right = x(indexAtTime(this.times, hub.endTime));
      const top = y(hub.zg);
      ctx.fillStyle = `rgba(${gold}, ${hub.latest ? 0.55 : 0.28})`;
      ctx.fillRect(left, top, Math.max(2, right - left), Math.max(2, y(hub.zd) - top));
    }

    ctx.beginPath();
    this.closes.forEach((close, index) => {
      if (index === 0) ctx.moveTo(x(index), y(close));
      else ctx.lineTo(x(index), y(close));
    });
    ctx.strokeStyle = `rgba(${ink}, 0.7)`;
    ctx.lineWidth = 1;
    ctx.stroke();

    const from = Math.min(count - 1, Math.max(0, this.from));
    const to = Math.min(count - 1, Math.max(0, this.to));
    if (to > from) {
      const left = x(from);
      const right = x(to);
      ctx.fillStyle = `rgba(${cssVar('--paper-rgb', '13, 12, 10')}, 0.62)`;
      ctx.fillRect(0, 0, left, height);
      ctx.fillRect(right, 0, width - right, height);
      ctx.strokeStyle = `rgba(${ink}, 0.55)`;
      ctx.strokeRect(left + 0.5, 0.5, Math.max(1, right - left - 1), height - 1);
    }
  }
}
