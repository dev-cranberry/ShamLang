import { useEffect, useRef } from 'react';

export class CrescentMashrabiya {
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
    if (!this.paused) this.time += 0.015;
    const { ctx, width: w, height: h } = this;
    const bg = ctx.createRadialGradient(w * 0.74, h * 0.26, 0, w * 0.5, h * 0.5, Math.max(w, h) * 0.92);
    bg.addColorStop(0, '#0f302c'); bg.addColorStop(0.45, '#071a18'); bg.addColorStop(1, '#040a0a');
    ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);

    const mx = w * 0.76, my = h * 0.28, mr = Math.min(w, h) * 0.135;
    ctx.fillStyle = '#ebd299'; ctx.beginPath(); ctx.arc(mx, my, mr, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#0c2623'; ctx.beginPath(); ctx.arc(mx + mr * 0.34, my - mr * 0.18, mr * 0.88, 0, Math.PI * 2); ctx.fill();
  }

  public destroy(): void {
    if (this.rafId !== null) cancelAnimationFrame(this.rafId);
    if (this.ro) this.ro.disconnect();
    window.removeEventListener('resize', this.onWinResize);
  }
}

export function CrescentMashrabiyaWallpaper() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const wallpaper = new CrescentMashrabiya(canvas);
    wallpaper.start();
    return () => wallpaper.destroy();
  }, []);

  return (
    <div className="interactive-dots-backdrop" aria-hidden="true">
      <canvas ref={canvasRef} className="interactive-dots-canvas" />
    </div>
  );
}
