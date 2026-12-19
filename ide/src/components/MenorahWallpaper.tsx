import { useEffect, useRef } from 'react';

interface DustMote {
  rx: number;
  ry: number;
  r: number;
  vy: number;
  drift: number;
  phase: number;
  alpha: number;
}

export class SapphireCathedral {
  private ctx: CanvasRenderingContext2D;
  private rafId: number | null = null;
  private ro: ResizeObserver | null = null;
  private onWinResize: () => void;
  private width = 800;
  private height = 420;
  private time = 0;
  private paused = false;
  private motes: DustMote[] = [];

  constructor(private canvas: HTMLCanvasElement) {
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('2D context unavailable');
    this.ctx = ctx;
    this.canvas.style.pointerEvents = 'none';
    this.canvas.style.display = 'block';
    this.canvas.style.width = '100%';
    this.canvas.style.height = '100%';

    this.motes = Array.from({ length: 48 }, () => ({
      rx: Math.random(),
      ry: Math.random(),
      r: 0.75 + Math.random() * 1.4,
      vy: 0.00035 + Math.random() * 0.0007,
      drift: 0.00018 + Math.random() * 0.0003,
      phase: Math.random() * Math.PI * 2,
      alpha: 0.2 + Math.random() * 0.45,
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

  private drawStarOfDavid(cx: number, cy: number, r: number, alpha: number): void {
    const { ctx } = this;
    ctx.strokeStyle = `rgba(147, 197, 253, ${alpha.toFixed(3)})`;
    ctx.lineWidth = 0.85;
    for (let k = 0; k < 2; k++) {
      ctx.beginPath();
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2 - Math.PI / 2 + (k * Math.PI) / 3;
        const px = cx + Math.cos(a) * r;
        const py = cy + Math.sin(a) * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.stroke();
    }
  }

  private draw(): void {
    if (!this.paused) this.time += 0.022;
    const { ctx, width: w, height: h, time } = this;
    const scale = Math.max(0.6, Math.min(1.25, w / 920));
    const cx = w * 0.5;

    const bg = ctx.createRadialGradient(cx, h * 0.4, 0, cx, h * 0.5, Math.max(w, h) * 0.92);
    bg.addColorStop(0, '#0d1e42');
    bg.addColorStop(0.5, '#071026');
    bg.addColorStop(1, '#040814');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    const archW = Math.min(w * 0.62, 540 * scale);
    const archTop = h * 0.08;
    for (let i = 0; i < 2; i++) {
      const inset = i * 16 * scale;
      ctx.strokeStyle = i === 0 ? 'rgba(186, 214, 247, 0.16)' : 'rgba(186, 214, 247, 0.08)';
      ctx.lineWidth = i === 0 ? 1 : 0.75;
      ctx.beginPath();
      ctx.moveTo(cx - archW * 0.5 + inset, h);
      ctx.lineTo(cx - archW * 0.5 + inset, h * 0.44);
      ctx.quadraticCurveTo(cx - archW * 0.42 + inset, archTop + 26 * scale + inset, cx, archTop + inset);
      ctx.quadraticCurveTo(cx + archW * 0.42 - inset, archTop + 26 * scale + inset, cx + archW * 0.5 - inset, h * 0.44);
      ctx.lineTo(cx + archW * 0.5 - inset, h);
      ctx.stroke();
    }

    const starPulse = 0.085 + Math.sin(time * 0.45) * 0.025;
    this.drawStarOfDavid(cx, h * 0.37, Math.min(w, h) * 0.22, starPulse);
    ctx.strokeStyle = `rgba(147, 197, 253, ${(starPulse * 0.75).toFixed(3)})`;
    ctx.lineWidth = 0.7;
    ctx.beginPath();
    ctx.arc(cx, h * 0.37, Math.min(w, h) * 0.24, 0, Math.PI * 2);
    ctx.stroke();

    for (const m of this.motes) {
      if (!this.paused) {
        m.ry -= m.vy;
        m.rx += Math.sin(time * 0.45 + m.phase) * m.drift;
        if (m.ry < -0.04) { m.ry = 1.04; m.rx = Math.random(); }
      }
      const tw = 0.55 + 0.45 * Math.sin(time * 1.4 + m.phase);
      ctx.fillStyle = `rgba(219, 234, 254, ${(m.alpha * tw).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(m.rx * w, m.ry * h, m.r * scale, 0, Math.PI * 2);
      ctx.fill();
    }

    const baseY = h * 0.87;
    const armBaseY = h * 0.68;
    const cupY = h * 0.50;
    const span = Math.min(w * 0.66, 540 * scale);
    const half = span * 0.5;

    ctx.strokeStyle = 'rgba(226, 224, 212, 0.5)';
    ctx.fillStyle = 'rgba(14, 24, 48, 0.9)';
    ctx.lineWidth = 1;
    const tiers = [
      { w: span * 0.28, h: 10 * scale },
      { w: span * 0.20, h: 8 * scale },
      { w: span * 0.12, h: 8 * scale },
    ];
    let ty = baseY;
    for (const t of tiers) {
      ctx.fillRect(cx - t.w * 0.5, ty - t.h, t.w, t.h);
      ctx.strokeRect(cx - t.w * 0.5, ty - t.h, t.w, t.h);
      ty -= t.h;
    }

    ctx.strokeStyle = 'rgba(232, 226, 208, 0.65)';
    ctx.lineWidth = 2.4 * scale;
    ctx.beginPath();
    ctx.moveTo(cx, ty);
    ctx.lineTo(cx, cupY - 26 * scale);
    ctx.stroke();

    for (let i = 0; i < 9; i++) {
      const norm = (i - 4) / 4;
      const isShamash = i === 4;
      const px = cx + norm * half;
      const py = isShamash ? cupY - 26 * scale : cupY;
      const flick = 0.88 + 0.12 * Math.sin(time * 3.1 + i * 1.45);
      const sway = Math.sin(time * 1.8 + i * 0.92) * 2.2 * scale;

      if (!isShamash) {
        const armDip = armBaseY - Math.abs(px - cx) * 0.24;
        ctx.strokeStyle = 'rgba(218, 212, 196, 0.55)';
        ctx.lineWidth = 1.5 * scale;
        ctx.beginPath();
        ctx.moveTo(cx, armDip);
        ctx.bezierCurveTo(cx + (px - cx) * 0.48, armDip + 16 * scale, px, py + 40 * scale, px, py);
        ctx.stroke();
      }

      ctx.fillStyle = 'rgba(226, 216, 192, 0.7)';
      ctx.beginPath();
      ctx.ellipse(px, py, 7 * scale, 2.6 * scale, 0, 0, Math.PI * 2);
      ctx.fill();

      const taperH = 26 * scale;
      const taperGrad = ctx.createLinearGradient(px, py - taperH, px, py);
      taperGrad.addColorStop(0, 'rgba(255, 250, 238, 0.9)');
      taperGrad.addColorStop(1, 'rgba(186, 206, 232, 0.48)');
      ctx.strokeStyle = taperGrad;
      ctx.lineWidth = 2.8 * scale;
      ctx.beginPath();
      ctx.moveTo(px, py - 1);
      ctx.lineTo(px, py - taperH);
      ctx.stroke();

      const fx = px;
      const fy = py - taperH - 2 * scale;
      const fh = 18 * scale * flick;
      const halo = ctx.createRadialGradient(fx + sway * 0.4, fy - fh * 0.4, 0, fx + sway * 0.4, fy - fh * 0.4, 72 * scale * flick);
      halo.addColorStop(0, 'rgba(255, 235, 178, 0.26)');
      halo.addColorStop(0.35, 'rgba(147, 197, 253, 0.14)');
      halo.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(fx + sway * 0.4, fy - fh * 0.4, 72 * scale * flick, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = 'rgba(255, 224, 150, 0.92)';
      ctx.beginPath();
      ctx.moveTo(fx, fy);
      ctx.bezierCurveTo(fx - 4.2 * scale, fy - fh * 0.35, fx + sway * 0.3, fy - fh * 0.85, fx + sway, fy - fh);
      ctx.bezierCurveTo(fx + sway * 0.8 + 4.2 * scale, fy - fh * 0.65, fx + 4.2 * scale, fy - fh * 0.25, fx, fy);
      ctx.fill();

      ctx.fillStyle = 'rgba(255, 252, 236, 0.95)';
      ctx.beginPath();
      ctx.ellipse(fx + sway * 0.25, fy - fh * 0.32, 1.8 * scale, 4.2 * scale, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  public destroy(): void {
    if (this.rafId !== null) cancelAnimationFrame(this.rafId);
    if (this.ro) this.ro.disconnect();
    window.removeEventListener('resize', this.onWinResize);
  }
}

export function MenorahWallpaper() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const cathedral = new SapphireCathedral(canvas);
    cathedral.start();
    return () => cathedral.destroy();
  }, []);

  return (
    <div className="interactive-dots-backdrop" aria-hidden="true">
      <canvas ref={canvasRef} className="interactive-dots-canvas" />
    </div>
  );
}
