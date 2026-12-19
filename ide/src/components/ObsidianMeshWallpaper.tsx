import { useEffect, useRef } from 'react';

export interface NoiseMeshOptions {
  lineCount?: number;
  speed?: number;
  color?: string;
  background?: string;
}

export class ObsidianNoiseMesh {
  private ctx: CanvasRenderingContext2D;
  private rafId: number | null = null;
  private time = 0;
  private width = 0;
  private height = 0;
  private ro: ResizeObserver;

  constructor(
    private canvas: HTMLCanvasElement,
    private options: NoiseMeshOptions = {}
  ) {
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('2D context unavailable');
    this.ctx = ctx;
    this.canvas.style.pointerEvents = 'none';

    this.ro = new ResizeObserver(() => this.resize());
    if (canvas.parentElement) this.ro.observe(canvas.parentElement);
    this.resize();
  }

  private resize(): void {
    const parent = this.canvas.parentElement;
    if (!parent) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.width = parent.clientWidth;
    this.height = parent.clientHeight;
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

  private draw(): void {
    const { ctx, width: w, height: h } = this;
    const lines = this.options.lineCount ?? 26;
    const speed = this.options.speed ?? 0.008;
    const color = this.options.color ?? '228, 228, 231';
    this.time += speed;

    ctx.fillStyle = this.options.background ?? '#09090b';
    ctx.fillRect(0, 0, w, h);

    for (let i = 0; i < lines; i++) {
      const progress = i / (lines - 1);
      const baseY = h * (0.14 + progress * 0.72);
      ctx.beginPath();
      const alpha = 0.07 + Math.sin(progress * Math.PI) * 0.24;
      ctx.strokeStyle = `rgba(${color}, ${alpha.toFixed(3)})`;
      ctx.lineWidth = 1;

      for (let x = -20; x <= w + 20; x += 12) {
        const nx = x * 0.0045;
        const y =
          baseY +
          Math.sin(nx * 2.2 + this.time + i * 0.22) * 24 +
          Math.cos(nx * 4.1 - this.time * 0.8 + i * 0.14) * 12;
        if (x === -20) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  }

  public destroy(): void {
    if (this.rafId !== null) cancelAnimationFrame(this.rafId);
    this.ro.disconnect();
  }
}

export function ObsidianMeshWallpaper() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const mesh = new ObsidianNoiseMesh(canvas);
    mesh.start();
    return () => mesh.destroy();
  }, []);

  return (
    <div className="interactive-dots-backdrop" aria-hidden="true">
      <canvas ref={canvasRef} className="interactive-dots-canvas" />
    </div>
  );
}
