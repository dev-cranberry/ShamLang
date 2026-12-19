import { useEffect, useRef } from 'react';

interface Bubble { rx: number; ry: number; r: number; vy: number; drift: number; phase: number; alpha: number; isBokeh: boolean; }
interface Burst { rx: number; ry: number; progress: number; speed: number; maxR: number; rays: number; }

export class ChampagneClockwork {
  private ctx: CanvasRenderingContext2D;
  private rafId: number | null = null;
  private ro: ResizeObserver | null = null;
  private onWinResize: () => void;
  private width = 800;
  private height = 450;
  private time = 0;
  private paused = false;
  private bubbles: Bubble[] = [];
  private bursts: Burst[] = [
    { rx: 0.22, ry: 0.30, progress: 0.15, speed: 0.0042, maxR: 72, rays: 16 },
    { rx: 0.78, ry: 0.26, progress: 0.62, speed: 0.0038, maxR: 84, rays: 20 },
    { rx: 0.50, ry: 0.22, progress: 0.88, speed: 0.0035, maxR: 68, rays: 12 },
  ];

  constructor(private canvas: HTMLCanvasElement) {
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('2D context unavailable');
    this.ctx = ctx;
    this.canvas.style.pointerEvents = 'none';
    this.bubbles = Array.from({ length: 58 }, (_, i) => ({
      rx: Math.random(), ry: Math.random(),
      r: i < 12 ? 12 + Math.random() * 22 : 0.9 + Math.random() * 2.2,
      vy: i < 12 ? 0.00024 + Math.random() * 0.00028 : 0.0006 + Math.random() * 0.0009,
      drift: 0.00018 + Math.random() * 0.00032,
      phase: Math.random() * Math.PI * 2,
      alpha: i < 12 ? 0.055 + Math.random() * 0.06 : 0.25 + Math.random() * 0.45,
      isBokeh: i < 12,
    }));
    this.onWinResize = () => this.resize();
    if (typeof ResizeObserver !== 'undefined' && canvas.parentElement) {
      this.ro = new ResizeObserver(() => this.resize());
      this.ro.observe(canvas.parentElement);
    }
    window.addEventListener('resize', this.onWinResize);
    this.resize();
  }

  public resize(): void {
    const p = this.canvas.parentElement;
    const rect = this.canvas.getBoundingClientRect();
    const w = (p ? p.clientWidth : 0) || rect.width || window.innerWidth || 800;
    const h = (p ? p.clientHeight : 0) || rect.height || window.innerHeight || 450;
    const dpr = Math.min(2, Math.max(1, window.devicePixelRatio || 1));
    this.width = w; this.height = h;
    this.canvas.width = Math.floor(w * dpr);
    this.canvas.height = Math.floor(h * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  public start(): void {
    this.paused = false;
    if (this.rafId !== null) return;
    const loop = () => { this.draw(); this.rafId = requestAnimationFrame(loop); };
    this.rafId = requestAnimationFrame(loop);
  }

  public pause(): void { this.paused = true; }
  public resume(): void { this.paused = false; this.start(); }

  private draw(): void {
    if (!this.paused) this.time += 0.012;
    const { ctx, width: w, height: h, time } = this;
    const cx = w * 0.5, cy = h * 0.54, minDim = Math.min(w, h);
    const scale = Math.max(0.6, Math.min(1.25, w / 920));

    const bg = ctx.createRadialGradient(cx, cy, 0, cx, cy, Math.max(w, h) * 0.9);
    bg.addColorStop(0, '#131622'); bg.addColorStop(0.55, '#0b0c12'); bg.addColorStop(1, '#050508');
    ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);

    ctx.save(); ctx.translate(cx, cy); ctx.rotate(time * 0.035);
    ctx.strokeStyle = 'rgba(217, 184, 122, 0.24)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(0, 0, minDim * 0.38, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = 'rgba(232, 206, 152, 0.34)'; ctx.beginPath();
    for (let i = 0; i < 60; i++) {
      const a = (i / 60) * Math.PI * 2;
      const rIn = minDim * (i % 5 === 0 ? 0.315 : 0.345);
      ctx.moveTo(Math.cos(a) * rIn, Math.sin(a) * rIn);
      ctx.lineTo(Math.cos(a) * minDim * 0.375, Math.sin(a) * minDim * 0.375);
    }
    ctx.stroke(); ctx.restore();

    for (const b of this.bursts) {
      if (!this.paused) { b.progress += b.speed; if (b.progress >= 1) b.progress = 0; }
      const ease = 1 - Math.pow(1 - b.progress, 3);
      const alpha = Math.sin(b.progress * Math.PI) * 0.55;
      const r = b.maxR * scale * ease;
      ctx.strokeStyle = `rgba(255, 244, 214, ${alpha.toFixed(3)})`; ctx.beginPath();
      for (let i = 0; i < b.rays; i++) {
        const a = (i / b.rays) * Math.PI * 2;
        ctx.moveTo(b.rx * w + Math.cos(a) * r * 0.28, b.ry * h + Math.sin(a) * r * 0.28);
        ctx.lineTo(b.rx * w + Math.cos(a) * r, b.ry * h + Math.sin(a) * r);
      }
      ctx.stroke();
    }

    for (const b of this.bubbles) {
      if (!this.paused) { b.ry -= b.vy; if (b.ry < -0.06) { b.ry = 1.06; b.rx = Math.random(); } }
      ctx.strokeStyle = `rgba(255, 240, 204, ${b.alpha.toFixed(3)})`;
      ctx.beginPath(); ctx.arc(b.rx * w, b.ry * h, b.isBokeh ? b.r * 0.3 : b.r * scale, 0, Math.PI * 2); ctx.stroke();
    }
  }

  public destroy(): void {
    if (this.rafId !== null) cancelAnimationFrame(this.rafId);
    if (this.ro) this.ro.disconnect();
    window.removeEventListener('resize', this.onWinResize);
  }
}

export function ChampagneClockworkWallpaper() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const wallpaper = new ChampagneClockwork(canvas);
    wallpaper.start();
    return () => wallpaper.destroy();
  }, []);

  return (
    <div className="interactive-dots-backdrop" aria-hidden="true">
      <canvas ref={canvasRef} className="interactive-dots-canvas" />
    </div>
  );
}
