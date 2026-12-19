import { useEffect, useRef } from 'react';

interface Crystal {
  rx: number;
  ry: number;
  r: number;
  vy: number;
  drift: number;
  rot: number;
  vRot: number;
  phase: number;
  alpha: number;
  isDetailed: boolean;
}

interface Ornament {
  rx: number;
  len: number;
  size: number;
  phase: number;
  speed: number;
  amp: number;
}

export class EvergreenFiligree {
  private ctx: CanvasRenderingContext2D;
  private rafId: number | null = null;
  private ro: ResizeObserver | null = null;
  private onWinResize: () => void;
  private width = 800;
  private height = 420;
  private time = 0;
  private paused = false;
  private crystals: Crystal[] = [];
  private ornaments: Ornament[] = [
    { rx: 0.14, len: 0.29, size: 13, phase: 0.2, speed: 0.65, amp: 0.045 },
    { rx: 0.26, len: 0.18, size: 9,  phase: 1.9, speed: 0.82, amp: 0.055 },
    { rx: 0.74, len: 0.20, size: 10, phase: 3.1, speed: 0.78, amp: 0.05 },
    { rx: 0.86, len: 0.32, size: 14, phase: 4.4, speed: 0.6,  amp: 0.042 },
  ];

  constructor(private canvas: HTMLCanvasElement) {
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('2D context unavailable');
    this.ctx = ctx;
    this.canvas.style.pointerEvents = 'none';
    this.canvas.style.display = 'block';
    this.canvas.style.width = '100%';
    this.canvas.style.height = '100%';

    this.crystals = Array.from({ length: 42 }, () => ({
      rx: Math.random(),
      ry: Math.random(),
      r: 2.5 + Math.random() * 5.2,
      vy: 0.00045 + Math.random() * 0.0008,
      drift: 0.00025 + Math.random() * 0.00045,
      rot: Math.random() * Math.PI * 2,
      vRot: (Math.random() - 0.5) * 0.012,
      phase: Math.random() * Math.PI * 2,
      alpha: 0.25 + Math.random() * 0.45,
      isDetailed: Math.random() > 0.42,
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

  private drawPineCorner(ox: number, oy: number, flipX: number, sway: number, scale: number): void {
    const { ctx } = this;
    ctx.save();
    ctx.translate(ox, oy);
    ctx.scale(flipX, 1);
    ctx.rotate(sway);

    ctx.strokeStyle = 'rgba(216, 184, 122, 0.26)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, 8 * scale);
    ctx.bezierCurveTo(90 * scale, 12 * scale, 175 * scale, 50 * scale, 250 * scale, 128 * scale);
    ctx.stroke();

    const drawBough = (
      x0: number, y0: number, cx1: number, cy1: number,
      cx2: number, cy2: number, x1: number, y1: number, needles: number
    ) => {
      ctx.strokeStyle = 'rgba(182, 148, 88, 0.45)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.bezierCurveTo(cx1, cy1, cx2, cy2, x1, y1);
      ctx.stroke();

      ctx.lineWidth = 0.75;
      for (let i = 1; i <= needles; i++) {
        const t = i / needles;
        const mt = 1 - t;
        const px = mt * mt * mt * x0 + 3 * mt * mt * t * cx1 + 3 * mt * t * t * cx2 + t * t * t * x1;
        const py = mt * mt * mt * y0 + 3 * mt * mt * t * cy1 + 3 * mt * t * t * cy2 + t * t * t * y1;
        const tx = 3 * mt * mt * (cx1 - x0) + 6 * mt * t * (cx2 - cx1) + 3 * t * t * (x1 - cx2);
        const ty = 3 * mt * mt * (cy1 - y0) + 6 * mt * t * (cy2 - cy1) + 3 * t * t * (y1 - cy2);
        const ang = Math.atan2(ty, tx);
        const len = (10 + (1 - t) * 14) * scale;

        ctx.strokeStyle = i % 3 === 0 ? 'rgba(218, 188, 128, 0.5)' : 'rgba(64, 120, 92, 0.65)';
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(px + Math.cos(ang + 0.7) * len, py + Math.sin(ang + 0.7) * len);
        ctx.moveTo(px, py);
        ctx.lineTo(px + Math.cos(ang - 0.7) * len, py + Math.sin(ang - 0.7) * len);
        ctx.stroke();
      }
    };

    drawBough(-6, -4, 65 * scale, 22 * scale, 128 * scale, 62 * scale, 198 * scale, 118 * scale, 22);
    drawBough(-6, 14 * scale, 48 * scale, 46 * scale, 86 * scale, 96 * scale, 128 * scale, 152 * scale, 16);
    drawBough(16 * scale, -6, 102 * scale, 10 * scale, 186 * scale, 26 * scale, 268 * scale, 58 * scale, 18);
    ctx.restore();
  }

  private drawSnowCrystal(x: number, y: number, r: number, rot: number, alpha: number): void {
    const { ctx } = this;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.strokeStyle = `rgba(232, 240, 236, ${alpha.toFixed(3)})`;
    ctx.lineWidth = 0.85;
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      const bx = Math.cos(a) * r * 0.6;
      const by = Math.sin(a) * r * 0.6;
      const bl = r * 0.36;
      ctx.moveTo(bx, by);
      ctx.lineTo(bx + Math.cos(a + 0.65) * bl, by + Math.sin(a + 0.65) * bl);
      ctx.moveTo(bx, by);
      ctx.lineTo(bx + Math.cos(a - 0.65) * bl, by + Math.sin(a - 0.65) * bl);
    }
    ctx.stroke();
    ctx.restore();
  }

  private draw(): void {
    if (!this.paused) this.time += 0.015;
    const { ctx, width: w, height: h, time } = this;
    const scale = Math.max(0.6, Math.min(1.25, w / 920));

    const bg = ctx.createRadialGradient(w * 0.5, h * 0.95, 0, w * 0.5, h * 0.45, Math.max(w, h) * 0.95);
    bg.addColorStop(0, '#10241b');
    bg.addColorStop(0.45, '#07130e');
    bg.addColorStop(1, '#040806');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    const hearth = ctx.createRadialGradient(w * 0.5, h * 1.05, 0, w * 0.5, h * 1.05, Math.max(w, h) * 0.66);
    hearth.addColorStop(0, 'rgba(218, 174, 96, 0.28)');
    hearth.addColorStop(0.42, 'rgba(170, 122, 56, 0.09)');
    hearth.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = hearth;
    ctx.fillRect(0, 0, w, h);

    const pad = 16 * scale;
    ctx.strokeStyle = 'rgba(216, 184, 122, 0.14)';
    ctx.lineWidth = 0.8;
    ctx.strokeRect(pad, pad, w - pad * 2, h - pad * 2);

    for (const o of this.ornaments) {
      const ax = o.rx * w;
      const angle = Math.sin(time * o.speed + o.phase) * o.amp;
      const len = o.len * h;
      const ox = ax + Math.sin(angle) * len;
      const oy = Math.cos(angle) * len;
      const glint = 0.45 + 0.55 * Math.pow(0.5 + 0.5 * Math.sin(time * 1.8 + o.phase), 2);
      const s = o.size * scale;

      ctx.strokeStyle = 'rgba(216, 184, 122, 0.30)';
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.moveTo(ax, 0);
      ctx.lineTo(ox, oy);
      ctx.stroke();

      const hg = ctx.createRadialGradient(ox, oy, 0, ox, oy, s * 2.5);
      hg.addColorStop(0, `rgba(245, 218, 152, ${(glint * 0.35).toFixed(3)})`);
      hg.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = hg;
      ctx.beginPath();
      ctx.arc(ox, oy, s * 2.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.save();
      ctx.translate(ox, oy);
      ctx.rotate(angle * 1.5);
      ctx.strokeStyle = `rgba(236, 206, 142, ${(0.55 + glint * 0.4).toFixed(3)})`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const r = i % 2 === 0 ? s : s * 0.42;
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      ctx.stroke();
      ctx.fillStyle = `rgba(255, 240, 198, ${(0.65 + glint * 0.35).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(0, 0, s * 0.22, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    for (const c of this.crystals) {
      if (!this.paused) {
        c.ry += c.vy;
        c.rx += Math.sin(time * 0.65 + c.phase) * c.drift;
        c.rot += c.vRot;
        if (c.ry > 1.06) { c.ry = -0.06; c.rx = Math.random(); }
        if (c.rx > 1.06) c.rx = -0.06;
        if (c.rx < -0.06) c.rx = 1.06;
      }
      const x = c.rx * w;
      const y = c.ry * h;
      if (c.isDetailed) {
        this.drawSnowCrystal(x, y, c.r * scale * 1.25, c.rot, c.alpha);
      } else {
        ctx.fillStyle = `rgba(232, 240, 236, ${(c.alpha * 0.78).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(x, y, Math.max(1, c.r * 0.36 * scale), 0, Math.PI * 2);
        ctx.fill();
      }
    }

    const sway = Math.sin(time * 0.5) * 0.024;
    this.drawPineCorner(0, 0, 1, sway, scale);
    this.drawPineCorner(w, 0, -1, -sway * 0.9, scale);
  }

  public destroy(): void {
    if (this.rafId !== null) cancelAnimationFrame(this.rafId);
    if (this.ro) this.ro.disconnect();
    window.removeEventListener('resize', this.onWinResize);
  }
}

export function ChristmasWallpaper() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const filigree = new EvergreenFiligree(canvas);
    filigree.start();
    return () => filigree.destroy();
  }, []);

  return (
    <div className="interactive-dots-backdrop" aria-hidden="true">
      <canvas ref={canvasRef} className="interactive-dots-canvas" />
    </div>
  );
}
