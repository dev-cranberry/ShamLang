import { useEffect, useRef } from 'react';

export interface TopographicOptions {
  background?: string;
  strokeRGB?: string;
  levels?: number;
  speed?: number;
  showLabels?: boolean;
}

export class TopographicContourDrift {
  private ctx: CanvasRenderingContext2D;
  private rafId: number | null = null;
  private ro: ResizeObserver;
  private width = 0;
  private height = 0;
  private time = 0;

  constructor(
    private canvas: HTMLCanvasElement,
    private options: TopographicOptions = {}
  ) {
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('2D context unavailable');
    this.ctx = ctx;
    this.canvas.style.pointerEvents = 'none';

    this.ro = new ResizeObserver(() => this.resize());
    if (canvas.parentElement) this.ro.observe(canvas.parentElement);
    this.resize();
  }

  public resize(): void {
    const parent = this.canvas.parentElement;
    if (!parent) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.width = Math.max(1, parent.clientWidth);
    this.height = Math.max(1, parent.clientHeight);
    this.canvas.width = Math.floor(this.width * dpr);
    this.canvas.height = Math.floor(this.height * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  private field(x: number, y: number, t: number): number {
    const nx = x * 0.0048;
    const ny = y * 0.0052;
    return (
      Math.sin(nx * 1.4 + t * 0.35) * Math.cos(ny * 1.2 - t * 0.25) +
      0.55 * Math.sin((nx + ny) * 1.8 - t * 0.22) +
      0.35 * Math.cos(nx * 2.9 - ny * 2.1 + t * 0.3)
    );
  }

  public start(): void {
    if (this.rafId !== null) return;
    const loop = () => {
      this.draw();
      this.rafId = requestAnimationFrame(loop);
    };
    this.rafId = requestAnimationFrame(loop);
  }

  public stop(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  private draw(): void {
    const { ctx, width: w, height: h } = this;
    const levels = this.options.levels ?? 10;
    const rgb = this.options.strokeRGB ?? '228, 228, 231';
    this.time += this.options.speed ?? 0.012;

    ctx.fillStyle = this.options.background ?? '#09090b';
    ctx.fillRect(0, 0, w, h);

    const step = 18;
    const cols = Math.ceil(w / step) + 1;
    const rows = Math.ceil(h / step) + 1;
    const grid = new Float32Array(cols * rows);

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        grid[r * cols + c] = this.field(c * step, r * step, this.time);
      }
    }

    const interp = (v1: number, v2: number, iso: number) =>
      Math.abs(v2 - v1) < 1e-6 ? 0.5 : (iso - v1) / (v2 - v1);

    for (let l = 0; l < levels; l++) {
      const iso = -1.4 + (l / (levels - 1)) * 2.8;
      const isMajor = l % 3 === 0;
      ctx.beginPath();
      ctx.strokeStyle = `rgba(${rgb}, ${isMajor ? 0.28 : 0.11})`;
      ctx.lineWidth = isMajor ? 1.15 : 0.7;

      for (let r = 0; r < rows - 1; r++) {
        for (let c = 0; c < cols - 1; c++) {
          const v0 = grid[r * cols + c];
          const v1 = grid[r * cols + c + 1];
          const v2 = grid[(r + 1) * cols + c + 1];
          const v3 = grid[(r + 1) * cols + c];
          const x = c * step;
          const y = r * step;

          const pts: [number, number][] = [];
          if ((v0 < iso) !== (v1 < iso)) pts.push([x + interp(v0, v1, iso) * step, y]);
          if ((v1 < iso) !== (v2 < iso)) pts.push([x + step, y + interp(v1, v2, iso) * step]);
          if ((v2 < iso) !== (v3 < iso)) pts.push([x + interp(v3, v2, iso) * step, y + step]);
          if ((v3 < iso) !== (v0 < iso)) pts.push([x, y + interp(v0, v3, iso) * step]);

          if (pts.length >= 2) {
            ctx.moveTo(pts[0][0], pts[0][1]);
            ctx.lineTo(pts[1][0], pts[1][1]);
            if (pts.length === 4) {
              ctx.moveTo(pts[2][0], pts[2][1]);
              ctx.lineTo(pts[3][0], pts[3][1]);
            }
          }
        }
      }
      ctx.stroke();
    }
  }

  public destroy(): void {
    this.stop();
    this.ro.disconnect();
  }
}

export function ContourDriftWallpaper() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const drift = new TopographicContourDrift(canvas);
    drift.start();
    return () => drift.destroy();
  }, []);

  return (
    <div className="interactive-dots-backdrop" aria-hidden="true">
      <canvas ref={canvasRef} className="interactive-dots-canvas" />
    </div>
  );
}
