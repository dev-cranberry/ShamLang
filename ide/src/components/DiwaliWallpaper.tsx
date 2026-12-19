import { useEffect, useRef } from 'react';

interface Ember {
  rx: number;
  ry: number;
  r: number;
  vy: number;
  drift: number;
  phase: number;
  alpha: number;
  isBokeh: boolean;
}

export class RoyalRangoliSilk {
  private ctx: CanvasRenderingContext2D;
  private rafId: number | null = null;
  private ro: ResizeObserver | null = null;
  private onWinResize: () => void;
  private width = 800;
  private height = 420;
  private time = 0;
  private paused = false;
  private embers: Ember[] = [];

  constructor(private canvas: HTMLCanvasElement) {
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('2D context unavailable');
    this.ctx = ctx;
    this.canvas.style.pointerEvents = 'none';
    this.canvas.style.display = 'block';
    this.canvas.style.width = '100%';
    this.canvas.style.height = '100%';

    this.embers = Array.from({ length: 48 }, (_, i) => ({
      rx: Math.random(),
      ry: Math.random(),
      r: i < 12 ? 12 + Math.random() * 20 : 1 + Math.random() * 2.2,
      vy: i < 12 ? 0.00028 + Math.random() * 0.0003 : 0.0005 + Math.random() * 0.00085,
      drift: 0.0002 + Math.random() * 0.00035,
      phase: Math.random() * Math.PI * 2,
      alpha: i < 12 ? 0.06 + Math.random() * 0.07 : 0.35 + Math.random() * 0.45,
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
    const parent = this.canvas.parentElement;
    let w = parent ? parent.clientWidth : 0;
    let h = parent ? parent.clientHeight : 0;
    if (!w || !h) {
      const rect = this.canvas.getBoundingClientRect();
      w = rect.width || window.innerWidth || 800;
      h = rect.height || window.innerHeight || 420;
    }
    const dpr = Math.min(2, Math.max(1, window.devicePixelRatio || 1));
    this.width = Math.max(1, w);
    this.height = Math.max(1, h);
    this.canvas.width = Math.floor(this.width * dpr);
    this.canvas.height = Math.floor(this.height * dpr);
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

  private drawRangoli(cx: number, cy: number, maxR: number, t: number): void {
    const { ctx } = this;
    ctx.save();
    ctx.translate(cx, cy);

    ctx.save();
    ctx.rotate(t * 0.04);
    ctx.strokeStyle = 'rgba(222, 178, 96, 0.24)';
    ctx.lineWidth = 0.85;
    ctx.beginPath();
    for (let i = 0; i < 32; i++) {
      const a = (i / 32) * Math.PI * 2;
      const x = Math.cos(a) * maxR * 0.94;
      const y = Math.sin(a) * maxR * 0.94;
      ctx.moveTo(x + maxR * 0.055, y);
      ctx.arc(x, y, maxR * 0.055, 0, Math.PI * 2);
    }
    ctx.stroke();
    ctx.restore();

    ctx.save();
    ctx.rotate(-t * 0.055);
    ctx.fillStyle = 'rgba(245, 200, 110, 0.34)';
    for (let i = 0; i < 40; i++) {
      const a = (i / 40) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * maxR * 0.84, Math.sin(a) * maxR * 0.84, i % 2 === 0 ? 2 : 1.1, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    ctx.save();
    ctx.rotate(t * 0.065);
    ctx.strokeStyle = 'rgba(226, 178, 92, 0.3)';
    ctx.lineWidth = 1;
    for (let i = 0; i < 16; i++) {
      ctx.save();
      ctx.rotate((i / 16) * Math.PI * 2);
      ctx.beginPath();
      ctx.moveTo(0, -maxR * 0.52);
      ctx.bezierCurveTo(maxR * 0.13, -maxR * 0.62, maxR * 0.11, -maxR * 0.76, 0, -maxR * 0.81);
      ctx.bezierCurveTo(-maxR * 0.11, -maxR * 0.76, -maxR * 0.13, -maxR * 0.62, 0, -maxR * 0.52);
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();

    ctx.save();
    ctx.rotate(-t * 0.085);
    ctx.strokeStyle = 'rgba(245, 158, 11, 0.28)';
    ctx.lineWidth = 0.85;
    ctx.beginPath();
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      const rr = i % 2 === 0 ? maxR * 0.56 : maxR * 0.41;
      const px = Math.cos(a) * rr;
      const py = Math.sin(a) * rr;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.stroke();
    ctx.restore();

    ctx.save();
    ctx.rotate(t * 0.11);
    ctx.strokeStyle = 'rgba(253, 224, 132, 0.4)';
    ctx.lineWidth = 1;
    for (let i = 0; i < 12; i++) {
      ctx.save();
      ctx.rotate((i / 12) * Math.PI * 2);
      ctx.beginPath();
      ctx.ellipse(0, -maxR * 0.26, maxR * 0.06, maxR * 0.12, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();

    ctx.strokeStyle = 'rgba(253, 230, 138, 0.36)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(0, 0, maxR * 0.52, 0, Math.PI * 2);
    ctx.moveTo(maxR * 0.1, 0);
    ctx.arc(0, 0, maxR * 0.1, 0, Math.PI * 2);
    ctx.stroke();

    ctx.restore();
  }

  private draw(): void {
    if (!this.paused) this.time += 0.015;
    const { ctx, width: w, height: h, time } = this;
    const scale = Math.max(0.6, Math.min(1.25, w / 920));

    const bg = ctx.createRadialGradient(w * 0.5, h * 0.52, 0, w * 0.5, h * 0.5, Math.max(w, h) * 0.92);
    bg.addColorStop(0, '#2a0f18');
    bg.addColorStop(0.48, '#17080d');
    bg.addColorStop(1, '#090406');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = 'rgba(222, 178, 96, 0.055)';
    ctx.lineWidth = 1;
    for (let i = 0; i < 8; i++) {
      const by = h * (0.14 + (i / 8) * 0.72);
      ctx.beginPath();
      for (let x = 0; x <= w; x += 28) {
        const y = by + Math.sin(x * 0.005 + time * 0.45 + i * 0.8) * 14;
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }

    this.drawRangoli(w * 0.5, h * 0.48, Math.min(w, h) * 0.44, time);

    for (const e of this.embers) {
      if (!this.paused) {
        e.ry -= e.vy;
        e.rx += Math.sin(time * 0.9 + e.phase) * e.drift;
        if (e.ry < -0.06) { e.ry = 1.06; e.rx = Math.random(); }
      }
      const x = e.rx * w;
      const y = e.ry * h;
      const breath = 0.65 + 0.35 * Math.sin(time * 1.6 + e.phase);
      const a = e.alpha * breath;
      if (e.isBokeh) {
        const g = ctx.createRadialGradient(x, y, 0, x, y, e.r * scale);
        g.addColorStop(0, `rgba(251, 191, 36, ${a.toFixed(3)})`);
        g.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(x, y, e.r * scale, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = `rgba(253, 214, 118, ${a.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(x, y, e.r * scale, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    const diyaCount = 7;
    const diyaSpan = Math.min(w * 0.78, 720 * scale);
    const diyaStart = (w - diyaSpan) * 0.5;
    for (let i = 0; i < diyaCount; i++) {
      const norm = i / (diyaCount - 1);
      const dx = diyaStart + norm * diyaSpan;
      const dy = h * 0.88 - Math.sin(norm * Math.PI) * 16 * scale;
      const flick = 0.86 + 0.14 * Math.sin(time * 3.3 + i * 1.5);
      const sway = Math.sin(time * 1.9 + i * 1.1) * 1.8 * scale;

      const glow = ctx.createRadialGradient(dx, dy - 8 * scale, 0, dx, dy - 8 * scale, 54 * scale * flick);
      glow.addColorStop(0, 'rgba(251, 191, 36, 0.28)');
      glow.addColorStop(0.45, 'rgba(217, 119, 6, 0.10)');
      glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(dx, dy - 8 * scale, 54 * scale * flick, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#2d1a10';
      ctx.strokeStyle = 'rgba(222, 178, 96, 0.65)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(dx - 16 * scale, dy);
      ctx.quadraticCurveTo(dx, dy + 13 * scale, dx + 16 * scale, dy);
      ctx.quadraticCurveTo(dx, dy - 3 * scale, dx - 16 * scale, dy);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = 'rgba(255, 224, 148, 0.94)';
      ctx.beginPath();
      ctx.moveTo(dx, dy - 2 * scale);
      ctx.bezierCurveTo(dx - 4 * scale, dy - 8 * scale, dx + sway * 0.4, dy - 16 * scale, dx + sway, dy - 21 * scale * flick);
      ctx.bezierCurveTo(dx + sway + 4 * scale, dy - 13 * scale, dx + 4 * scale, dy - 6 * scale, dx, dy - 2 * scale);
      ctx.fill();

      ctx.fillStyle = 'rgba(255, 252, 236, 0.95)';
      ctx.beginPath();
      ctx.ellipse(dx + sway * 0.25, dy - 7 * scale, 1.5 * scale, 3.6 * scale, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  public destroy(): void {
    if (this.rafId !== null) cancelAnimationFrame(this.rafId);
    if (this.ro) this.ro.disconnect();
    window.removeEventListener('resize', this.onWinResize);
  }
}

export function DiwaliWallpaper() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rangoli = new RoyalRangoliSilk(canvas);
    rangoli.start();
    return () => rangoli.destroy();
  }, []);

  return (
    <div className="interactive-dots-backdrop" aria-hidden="true">
      <canvas ref={canvasRef} className="interactive-dots-canvas" />
    </div>
  );
}
