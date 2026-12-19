import { useEffect, useRef } from 'react';

export class AuroraFrostPines {
  private ctx: CanvasRenderingContext2D;
  private rafId: number | null = null;
  private ro: ResizeObserver | null = null;
  private onWinResize: () => void;
  private width = 800;
  private height = 450;
  private time = 0;
  private paused = false;

  constructor(private canvas: HTMLCanvasElement) {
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
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#040712'); bg.addColorStop(0.58, '#071121'); bg.addColorStop(1, '#091a26');
    ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);

    const g = ctx.createLinearGradient(0, h * 0.14, 0, h * 0.56);
    g.addColorStop(0, 'rgba(139, 92, 246, 0)');
    g.addColorStop(0.5, 'rgba(52, 211, 153, 0.22)');
    g.addColorStop(1, 'rgba(16, 185, 129, 0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.moveTo(0, h * 0.14);
    for (let x = 0; x <= w; x += 24) {
      ctx.lineTo(x, h * (0.28 + Math.sin((x / w) * Math.PI * 2.2 + time * 0.6) * 0.055));
    }
    ctx.lineTo(w, h * 0.56); ctx.lineTo(0, h * 0.56); ctx.closePath(); ctx.fill();
  }

  public destroy(): void {
    if (this.rafId !== null) cancelAnimationFrame(this.rafId);
    if (this.ro) this.ro.disconnect();
    window.removeEventListener('resize', this.onWinResize);
  }
}

export function AuroraFrostPinesWallpaper() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const wallpaper = new AuroraFrostPines(canvas);
    wallpaper.start();
    return () => wallpaper.destroy();
  }, []);

  return (
    <div className="interactive-dots-backdrop" aria-hidden="true">
      <canvas ref={canvasRef} className="interactive-dots-canvas" />
    </div>
  );
}
