import { useEffect, useRef } from 'react';

export type Polarity = 'paper' | 'obsidian';

export class SwissDraftingGrid {
  private ctx: CanvasRenderingContext2D;
  private rafId: number | null = null;
  private ro: ResizeObserver | null = null;
  private onWinResize: () => void;
  private width = 800;
  private height = 450;
  private time = 0;
  private paused = false;

  constructor(private canvas: HTMLCanvasElement, private polarity: Polarity = 'obsidian') {
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('2D context unavailable');
    this.ctx = ctx;
    this.canvas.style.pointerEvents = 'none';
    this.onWinResize = () => this.resize();
    if (typeof ResizeObserver !== 'undefined' && canvas.parentElement) {
      this.ro = new ResizeObserver(() => this.resize());
      this.ro.observe(canvas.parentElement);
    }
    window.addEventListener('resize', this.onWinResize);
    this.resize();
  }

  public setPolarity(polarity: Polarity): void {
    this.polarity = polarity;
  }

  public resize(): void {
    const p = this.canvas.parentElement;
    const rect = this.canvas.getBoundingClientRect();
    const w = (p ? p.clientWidth : 0) || rect.width || window.innerWidth || 800;
    const h = (p ? p.clientHeight : 0) || rect.height || window.innerHeight || 450;
    const dpr = Math.min(2, Math.max(1, window.devicePixelRatio || 1));
    this.width = w;
    this.height = h;
    this.canvas.width = Math.floor(w * dpr);
    this.canvas.height = Math.floor(h * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  public start(): void {
    this.paused = false;
    if (this.rafId !== null) return;
    const loop = () => {
      this.draw();
      this.rafId = requestAnimationFrame(loop);
    };
    this.rafId = requestAnimationFrame(loop);
  }
  public pause(): void {
    this.paused = true;
  }
  public resume(): void {
    this.paused = false;
    this.start();
  }

  private draw(): void {
    if (!this.paused) this.time += 0.012;
    const { ctx, width: w, height: h, time } = this;
    const isPaper = this.polarity === 'paper';
    const bg = isPaper ? '#f4f4f0' : '#0a0a0a';
    const hairline = isPaper ? 'rgba(10,10,10,0.14)' : 'rgba(244,244,240,0.16)';
    const muted = isPaper ? 'rgba(10,10,10,0.34)' : 'rgba(244,244,240,0.36)';
    const bold = isPaper ? 'rgba(10,10,10,0.78)' : 'rgba(244,244,240,0.8)';
    const cobalt = '#002fa7';

    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
    const cell = Math.max(36, Math.round(Math.min(w, h) / 10));
    const cols = Math.ceil(w / cell);
    const rows = Math.ceil(h / cell);

    ctx.strokeStyle = hairline;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let c = 0; c <= cols; c++) {
      ctx.moveTo(c * cell + 0.5, 0);
      ctx.lineTo(c * cell + 0.5, h);
    }
    for (let r = 0; r <= rows; r++) {
      ctx.moveTo(0, r * cell + 0.5);
      ctx.lineTo(w, r * cell + 0.5);
    }
    ctx.stroke();

    const scanX = ((time * 0.14) % 1) * w;
    const scanY = (0.5 + 0.36 * Math.sin(time * 0.55)) * h;
    ctx.strokeStyle = cobalt;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(scanX, 0);
    ctx.lineTo(scanX, h);
    ctx.moveTo(0, scanY);
    ctx.lineTo(w, scanY);
    ctx.stroke();
    ctx.fillStyle = cobalt;
    ctx.fillRect(scanX - 5, scanY - 5, 10, 10);

    ctx.font = '700 10px "Space Mono", monospace';
    for (let c = 2; c < cols; c += 4) {
      for (let r = 2; r < rows; r += 4) {
        const cx = c * cell;
        const cy = r * cell;
        ctx.strokeStyle = bold;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(cx - 7, cy);
        ctx.lineTo(cx + 7, cy);
        ctx.moveTo(cx, cy - 7);
        ctx.lineTo(cx, cy + 7);
        ctx.stroke();
        ctx.fillStyle = muted;
        ctx.fillText(`${String(c).padStart(2, '0')}:${String(r).padStart(2, '0')}`, cx + 6, cy - 6);
      }
    }
  }

  public destroy(): void {
    if (this.rafId !== null) cancelAnimationFrame(this.rafId);
    if (this.ro) this.ro.disconnect();
    window.removeEventListener('resize', this.onWinResize);
  }
}

export class SwissConstructSlices {
  private ctx: CanvasRenderingContext2D;
  private rafId: number | null = null;
  private ro: ResizeObserver | null = null;
  private onWinResize: () => void;
  private width = 800;
  private height = 450;
  private time = 0;
  private paused = false;

  constructor(private canvas: HTMLCanvasElement, private polarity: Polarity = 'obsidian') {
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('2D context unavailable');
    this.ctx = ctx;
    this.canvas.style.pointerEvents = 'none';
    this.onWinResize = () => this.resize();
    if (typeof ResizeObserver !== 'undefined' && canvas.parentElement) {
      this.ro = new ResizeObserver(() => this.resize());
      this.ro.observe(canvas.parentElement);
    }
    window.addEventListener('resize', this.onWinResize);
    this.resize();
  }

  public setPolarity(polarity: Polarity): void {
    this.polarity = polarity;
  }

  public resize(): void {
    const p = this.canvas.parentElement;
    const rect = this.canvas.getBoundingClientRect();
    const w = (p ? p.clientWidth : 0) || rect.width || window.innerWidth || 800;
    const h = (p ? p.clientHeight : 0) || rect.height || window.innerHeight || 450;
    const dpr = Math.min(2, Math.max(1, window.devicePixelRatio || 1));
    this.width = w;
    this.height = h;
    this.canvas.width = Math.floor(w * dpr);
    this.canvas.height = Math.floor(h * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  public start(): void {
    this.paused = false;
    if (this.rafId !== null) return;
    const loop = () => {
      this.draw();
      this.rafId = requestAnimationFrame(loop);
    };
    this.rafId = requestAnimationFrame(loop);
  }
  public pause(): void {
    this.paused = true;
  }
  public resume(): void {
    this.paused = false;
    this.start();
  }

  private draw(): void {
    if (!this.paused) this.time += 0.011;
    const { ctx, width: w, height: h, time } = this;
    const isPaper = this.polarity === 'paper';
    const bg = isPaper ? '#f4f4f0' : '#0a0a0a';
    const fg = isPaper ? '#0a0a0a' : '#f4f4f0';
    const muted = isPaper ? 'rgba(10,10,10,0.34)' : 'rgba(244,244,240,0.36)';
    const cobalt = '#002fa7';

    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    const d1 = Math.sin(time * 0.55) * (w * 0.06);
    const d2 = Math.cos(time * 0.42) * (h * 0.09);
    const d3 = Math.sin(time * 0.72 + 1.4) * (w * 0.045);

    ctx.fillStyle = fg;
    ctx.fillRect(w * 0.08 + d1, h * 0.14, w * 0.22, h * 0.34);
    ctx.fillRect(w * 0.74, h * 0.08 + d2, Math.max(10, w * 0.025), h * 0.58);
    ctx.fillRect(w * 0.34 - d3, h * 0.76, w * 0.36, Math.max(12, h * 0.06));

    const step = Math.max(10, Math.min(20, w * 0.018));
    ctx.fillStyle = muted;
    for (let r = 0; r < 6; r++) {
      for (let c = 0; c < 11; c++) {
        const rad = 1.4 + Math.max(0, Math.sin(time * 1.4 + c * 0.35 + r * 0.45)) * 2.1;
        ctx.beginPath();
        ctx.arc(w * 0.38 + c * step, h * 0.16 + r * step, rad, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    const monoX = w * 0.56 + Math.sin(time * 0.38) * (w * 0.035);
    const monoY = h * 0.22 + Math.cos(time * 0.48) * (h * 0.05);
    ctx.fillStyle = cobalt;
    ctx.fillRect(monoX, monoY, w * 0.14, h * 0.48);
    ctx.strokeStyle = fg;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(monoX - w * 0.06, monoY + h * 0.12, w * 0.19, h * 0.22);
  }

  public destroy(): void {
    if (this.rafId !== null) cancelAnimationFrame(this.rafId);
    if (this.ro) this.ro.disconnect();
    window.removeEventListener('resize', this.onWinResize);
  }
}

export class SwissIndexLines {
  private ctx: CanvasRenderingContext2D;
  private rafId: number | null = null;
  private ro: ResizeObserver | null = null;
  private onWinResize: () => void;
  private width = 800;
  private height = 450;
  private time = 0;
  private paused = false;

  constructor(private canvas: HTMLCanvasElement, private polarity: Polarity = 'obsidian') {
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('2D context unavailable');
    this.ctx = ctx;
    this.canvas.style.pointerEvents = 'none';
    this.onWinResize = () => this.resize();
    if (typeof ResizeObserver !== 'undefined' && canvas.parentElement) {
      this.ro = new ResizeObserver(() => this.resize());
      this.ro.observe(canvas.parentElement);
    }
    window.addEventListener('resize', this.onWinResize);
    this.resize();
  }

  public setPolarity(polarity: Polarity): void {
    this.polarity = polarity;
  }

  public resize(): void {
    const p = this.canvas.parentElement;
    const rect = this.canvas.getBoundingClientRect();
    const w = (p ? p.clientWidth : 0) || rect.width || window.innerWidth || 800;
    const h = (p ? p.clientHeight : 0) || rect.height || window.innerHeight || 450;
    const dpr = Math.min(2, Math.max(1, window.devicePixelRatio || 1));
    this.width = w;
    this.height = h;
    this.canvas.width = Math.floor(w * dpr);
    this.canvas.height = Math.floor(h * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  public start(): void {
    this.paused = false;
    if (this.rafId !== null) return;
    const loop = () => {
      this.draw();
      this.rafId = requestAnimationFrame(loop);
    };
    this.rafId = requestAnimationFrame(loop);
  }
  public pause(): void {
    this.paused = true;
  }
  public resume(): void {
    this.paused = false;
    this.start();
  }

  private draw(): void {
    if (!this.paused) this.time += 0.013;
    const { ctx, width: w, height: h, time } = this;
    const isPaper = this.polarity === 'paper';
    const bg = isPaper ? '#f4f4f0' : '#0a0a0a';
    const fg = isPaper ? '#0a0a0a' : '#f4f4f0';
    const bold = isPaper ? 'rgba(10,10,10,0.78)' : 'rgba(244,244,240,0.8)';
    const cobalt = '#002fa7';

    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    const phi = 0.618;
    const v1 = w * (phi + Math.sin(time * 0.4) * 0.06);
    const v2 = w * (1 - phi + Math.cos(time * 0.35) * 0.05);
    const h1 = h * (0.382 + Math.sin(time * 0.48) * 0.045);
    const h2 = h * (0.72 + Math.cos(time * 0.32) * 0.04);

    ctx.strokeStyle = bold;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(v1, 0);
    ctx.lineTo(v1, h);
    ctx.moveTo(v2, 0);
    ctx.lineTo(v2, h);
    ctx.moveTo(0, h1);
    ctx.lineTo(w, h1);
    ctx.moveTo(0, h2);
    ctx.lineTo(w, h2);
    ctx.stroke();

    const barW = (0.28 + 0.22 * (0.5 + 0.5 * Math.sin(time * 0.85))) * w;
    ctx.fillStyle = cobalt;
    ctx.fillRect(0, h1 - 4, barW, 8);
    ctx.fillRect(v1 - 4, h2, 8, h - h2);

    ctx.fillStyle = fg;
    ctx.fillRect(v2 + 16, h1 + 22, Math.max(20, (v1 - v2 - 32) * ((time * 0.22) % 1)), 4);
  }

  public destroy(): void {
    if (this.rafId !== null) cancelAnimationFrame(this.rafId);
    if (this.ro) this.ro.disconnect();
    window.removeEventListener('resize', this.onWinResize);
  }
}

function useSwissCanvas(
  Factory: new (canvas: HTMLCanvasElement, polarity: Polarity) => { start(): void; destroy(): void },
  polarity: Polarity = 'obsidian'
) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const instance = new Factory(canvas, polarity);
    instance.start();
    return () => instance.destroy();
  }, [Factory, polarity]);
  return ref;
}

export function SwissDraftingGridWallpaper({ polarity = 'obsidian' }: { polarity?: Polarity }) {
  const ref = useSwissCanvas(SwissDraftingGrid, polarity);
  return <canvas ref={ref} style={{ position: 'fixed', inset: 0, width: '100%', height: '100%', zIndex: 0, pointerEvents: 'none' }} />;
}

export function SwissConstructSlicesWallpaper({ polarity = 'obsidian' }: { polarity?: Polarity }) {
  const ref = useSwissCanvas(SwissConstructSlices, polarity);
  return <canvas ref={ref} style={{ position: 'fixed', inset: 0, width: '100%', height: '100%', zIndex: 0, pointerEvents: 'none' }} />;
}

export function SwissIndexLinesWallpaper({ polarity = 'obsidian' }: { polarity?: Polarity }) {
  const ref = useSwissCanvas(SwissIndexLines, polarity);
  return <canvas ref={ref} style={{ position: 'fixed', inset: 0, width: '100%', height: '100%', zIndex: 0, pointerEvents: 'none' }} />;
}
