import { useEffect, useRef } from 'react';

interface GridPulse {
  originX: number;
  originY: number;
  angle: number;
  progress: number;
  speed: number;
  length: number;
}

export class BlueprintIsometricPulse {
  private ctx: CanvasRenderingContext2D;
  private rafId: number | null = null;
  private ro: ResizeObserver;
  private width = 0;
  private height = 0;
  private pulses: GridPulse[] = [];
  private cellSize = 44;

  constructor(private canvas: HTMLCanvasElement, private pulseCount = 8) {
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('2D context unavailable');
    this.ctx = ctx;
    this.canvas.style.pointerEvents = 'none';

    this.ro = new ResizeObserver(() => this.resize());
    if (canvas.parentElement) this.ro.observe(canvas.parentElement);
    this.resize();
    this.seedPulses();
  }

  private spawnPulse(): GridPulse {
    const angles = [Math.PI / 6, -Math.PI / 6, Math.PI / 2];
    const gx = Math.floor(Math.random() * 14) - 2;
    const gy = Math.floor(Math.random() * 10) - 2;
    return {
      originX: gx * this.cellSize * 1.2,
      originY: gy * this.cellSize * 0.9,
      angle: angles[Math.floor(Math.random() * angles.length)],
      progress: 0,
      speed: 0.008 + Math.random() * 0.008,
      length: 60 + Math.random() * 90,
    };
  }

  private seedPulses(): void {
    this.pulses = Array.from({ length: this.pulseCount }, () => {
      const p = this.spawnPulse();
      p.progress = Math.random();
      return p;
    });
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
    const { ctx, width: w, height: h, cellSize } = this;
    ctx.fillStyle = '#09090b';
    ctx.fillRect(0, 0, w, h);

    // Subtle isometric grid lines
    const dx = cellSize * Math.cos(Math.PI / 6);
    ctx.strokeStyle = 'rgba(228, 228, 231, 0.065)';
    ctx.lineWidth = 0.75;
    ctx.beginPath();
    for (let x = -h; x < w + h; x += dx * 2) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x + h * 1.732, h);
      ctx.moveTo(x, 0);
      ctx.lineTo(x - h * 1.732, h);
    }
    for (let x = 0; x < w + dx; x += dx) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
    }
    ctx.stroke();

    // Animated light pulses travelling along isometric axes
    for (let i = 0; i < this.pulses.length; i++) {
      const p = this.pulses[i];
      p.progress += p.speed;
      if (p.progress >= 1) {
        this.pulses[i] = this.spawnPulse();
        continue;
      }
      const dist = p.progress * Math.max(w, h) * 0.55;
      const sx = p.originX + Math.cos(p.angle) * (dist - p.length);
      const sy = p.originY + Math.sin(p.angle) * (dist - p.length);
      const ex = p.originX + Math.cos(p.angle) * dist;
      const ey = p.originY + Math.sin(p.angle) * dist;
      const alpha = Math.sin(p.progress * Math.PI) * 0.55;

      const grad = ctx.createLinearGradient(sx, sy, ex, ey);
      grad.addColorStop(0, 'rgba(244, 244, 245, 0)');
      grad.addColorStop(1, `rgba(244, 244, 245, ${alpha.toFixed(3)})`);
      ctx.strokeStyle = grad;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(ex, ey);
      ctx.stroke();
    }
  }

  public destroy(): void {
    this.stop();
    this.ro.disconnect();
  }
}

export function BlueprintIsometricWallpaper() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const pulse = new BlueprintIsometricPulse(canvas);
    pulse.start();
    return () => pulse.destroy();
  }, []);

  return (
    <div className="interactive-dots-backdrop" aria-hidden="true">
      <canvas ref={canvasRef} className="interactive-dots-canvas" />
    </div>
  );
}
