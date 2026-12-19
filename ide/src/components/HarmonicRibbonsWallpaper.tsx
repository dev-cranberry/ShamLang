import { useEffect, useRef } from 'react';

export class HarmonicLissajousRibbons {
  private ctx: CanvasRenderingContext2D;
  private rafId: number | null = null;
  private ro: ResizeObserver;
  private width = 0;
  private height = 0;
  private phase = 0;

  constructor(
    private canvas: HTMLCanvasElement,
    private ribbonCount = 16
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
    this.phase += 0.0055;

    ctx.fillStyle = '#09090b';
    ctx.fillRect(0, 0, w, h);

    const cx = w * 0.5;
    const cy = h * 0.5;
    const rx = w * 0.4;
    const ry = h * 0.38;
    const steps = 220;

    for (let r = 0; r < this.ribbonCount; r++) {
      const ratio = r / (this.ribbonCount - 1);
      const alpha = 0.05 + Math.sin(ratio * Math.PI) * 0.24;
      const offset = r * 0.14;
      ctx.beginPath();
      ctx.strokeStyle = `rgba(228, 228, 231, ${alpha.toFixed(3)})`;
      ctx.lineWidth = r % 4 === 0 ? 1.15 : 0.65;

      for (let i = 0; i <= steps; i++) {
        const t = (i / steps) * Math.PI * 2;
        const x = cx + Math.sin(t * 2 + this.phase + offset) * rx;
        const y = cy + Math.sin(t * 3 - this.phase * 0.7 + offset * 1.4) * ry;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  }

  public destroy(): void {
    this.stop();
    this.ro.disconnect();
  }
}

export function HarmonicRibbonsWallpaper() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ribbons = new HarmonicLissajousRibbons(canvas);
    ribbons.start();
    return () => ribbons.destroy();
  }, []);

  return (
    <div className="interactive-dots-backdrop" aria-hidden="true">
      <canvas ref={canvasRef} className="interactive-dots-canvas" />
    </div>
  );
}
