import { useEffect, useRef } from 'react';

interface CellSeed {
  x: number;
  y: number;
  vx: number;
  vy: number;
  phase: number;
}

export class VoronoiGlassCells {
  private ctx: CanvasRenderingContext2D;
  private rafId: number | null = null;
  private ro: ResizeObserver;
  private width = 0;
  private height = 0;
  private seeds: CellSeed[] = [];
  private time = 0;

  constructor(
    private canvas: HTMLCanvasElement,
    private seedCount = 16
  ) {
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('2D context unavailable');
    this.ctx = ctx;
    this.canvas.style.pointerEvents = 'none';

    this.ro = new ResizeObserver(() => this.resize());
    if (canvas.parentElement) this.ro.observe(canvas.parentElement);
    this.resize();
    this.initSeeds();
  }

  private initSeeds(): void {
    this.seeds = Array.from({ length: this.seedCount }, () => ({
      x: Math.random() * this.width,
      y: Math.random() * this.height,
      vx: (Math.random() - 0.5) * 0.28,
      vy: (Math.random() - 0.5) * 0.28,
      phase: Math.random() * Math.PI * 2,
    }));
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
    const { ctx, width: w, height: h, seeds } = this;
    this.time += 0.01;

    ctx.fillStyle = '#09090b';
    ctx.fillRect(0, 0, w, h);

    for (const s of seeds) {
      s.x += s.vx;
      s.y += s.vy;
      if (s.x < 0 || s.x > w) s.vx *= -1;
      if (s.y < 0 || s.y > h) s.vy *= -1;
    }

    // Soft glass cell glows
    for (const s of seeds) {
      const shimmer = 0.08 + Math.sin(this.time + s.phase) * 0.03;
      const g = ctx.createRadialGradient(s.x, s.y, 0, s.x, s.y, Math.min(w, h) * 0.34);
      g.addColorStop(0, `rgba(228, 228, 231, ${shimmer.toFixed(3)})`);
      g.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(s.x, s.y, Math.min(w, h) * 0.34, 0, Math.PI * 2);
      ctx.fill();
    }

    // Perpendicular bisector membrane edges
    const edgeDist = Math.min(w, h) * 0.48;
    ctx.lineWidth = 0.9;
    for (let i = 0; i < seeds.length; i++) {
      for (let j = i + 1; j < seeds.length; j++) {
        const a = seeds[i];
        const b = seeds[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d = Math.hypot(dx, dy);
        if (d < edgeDist) {
          const mx = (a.x + b.x) * 0.5;
          const my = (a.y + b.y) * 0.5;
          const nx = -dy / d;
          const ny = dx / d;
          const half = Math.max(0, (edgeDist - d) * 0.42);
          const alpha = (1 - d / edgeDist) * 0.28;
          ctx.strokeStyle = `rgba(228, 228, 231, ${alpha.toFixed(3)})`;
          ctx.beginPath();
          ctx.moveTo(mx - nx * half, my - ny * half);
          ctx.lineTo(mx + nx * half, my + ny * half);
          ctx.stroke();
        }
      }
    }
  }

  public destroy(): void {
    this.stop();
    this.ro.disconnect();
  }
}

export function GlassCellsWallpaper() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const cells = new VoronoiGlassCells(canvas);
    cells.start();
    return () => cells.destroy();
  }, []);

  return (
    <div className="interactive-dots-backdrop" aria-hidden="true">
      <canvas ref={canvasRef} className="interactive-dots-canvas" />
    </div>
  );
}
