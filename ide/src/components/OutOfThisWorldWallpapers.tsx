import { useEffect, useRef } from 'react';

export interface BrutalistOptions {
  isDark?: boolean;
}

export class BrutalistBlackHole {
  private ctx: CanvasRenderingContext2D;
  private rafId: number | null = null;
  private ro: ResizeObserver | null = null;
  private onWinResize: () => void;
  private width = 800;
  private height = 450;
  private time = 0;
  private paused = false;
  private isDark = true;
  private segments: { band: number; angle: number; len: number; speed: number; thickness: number; isCobalt: boolean }[];

  constructor(private canvas: HTMLCanvasElement, options: BrutalistOptions = {}) {
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('2D context unavailable');
    this.ctx = ctx;
    this.isDark = options.isDark ?? true;
    this.canvas.style.pointerEvents = 'none';
    this.segments = Array.from({ length: 22 }, (_, i) => ({
      band: 1.38 + (i % 5) * 0.28,
      angle: (i / 22) * Math.PI * 2,
      len: 0.22 + (i % 3) * 0.14,
      speed: 0.32 + (4 - (i % 5)) * 0.12,
      thickness: 4 + (i % 3) * 2.5,
      isCobalt: i % 6 === 0,
    }));
    this.onWinResize = () => this.resize();
    if (typeof ResizeObserver !== 'undefined' && canvas.parentElement) {
      this.ro = new ResizeObserver(() => this.resize());
      this.ro.observe(canvas.parentElement);
    }
    window.addEventListener('resize', this.onWinResize);
    this.resize();
  }

  public setPolarity(isDark: boolean): void { this.isDark = isDark; }
  public pause(): void { this.paused = true; }
  public resume(): void { this.paused = false; this.start(); }

  public resize(): void {
    const p = this.canvas.parentElement;
    const rect = this.canvas.getBoundingClientRect();
    const w = (p ? p.clientWidth : 0) || rect.width || window.innerWidth || 800;
    const h = (p ? p.clientHeight : 0) || rect.height || window.innerHeight || 450;
    const dpr = Math.min(2, Math.max(1, window.devicePixelRatio || 1));
    this.width = w; this.height = h;
    this.canvas.width = Math.floor(w * dpr); this.canvas.height = Math.floor(h * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  public start(): void {
    this.paused = false;
    if (this.rafId !== null) return;
    const loop = () => { this.draw(); this.rafId = requestAnimationFrame(loop); };
    this.rafId = requestAnimationFrame(loop);
  }

  private draw(): void {
    if (!this.paused) this.time += 0.015;
    const { ctx, width: w, height: h, isDark } = this;
    const bg = isDark ? '#0a0a0a' : '#f4f4f0';
    const fg = isDark ? '#f4f4f0' : '#0a0a0a';
    const muted = isDark ? 'rgba(244,244,240,0.35)' : 'rgba(10,10,10,0.35)';
    const faint = isDark ? 'rgba(244,244,240,0.14)' : 'rgba(10,10,10,0.14)';
    const cobalt = '#002fa7';
    const cx = w * 0.5, cy = h * 0.5, r = Math.min(w, h) * 0.15;

    ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = faint; ctx.lineWidth = 1; ctx.beginPath();
    ctx.moveTo(0, cy); ctx.lineTo(w, cy); ctx.moveTo(cx, 0); ctx.lineTo(cx, h); ctx.stroke();

    ctx.save(); ctx.translate(cx, cy); ctx.rotate(-0.14);
    for (let k = 1; k <= 4; k++) {
      ctx.strokeStyle = k === 2 ? cobalt : muted;
      ctx.setLineDash(k % 2 === 0 ? [5, 5] : []);
      ctx.beginPath(); ctx.arc(0, 0, r * (1.28 + k * 0.24), 0, Math.PI * 2); ctx.stroke();
    }
    ctx.setLineDash([]);
    for (const s of this.segments) {
      if (!this.paused) s.angle = (s.angle + s.speed * 0.015) % (Math.PI * 2);
      if (Math.sin(s.angle) < 0) {
        const rx = r * s.band; ctx.strokeStyle = s.isCobalt ? cobalt : fg; ctx.lineWidth = s.thickness;
        ctx.beginPath(); ctx.ellipse(0, 0, rx, rx * 0.26, 0, Math.max(Math.PI, s.angle), Math.min(Math.PI * 2, s.angle + s.len)); ctx.stroke();
      }
    }
    ctx.fillStyle = fg; ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = cobalt; ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(0, 0, r + 3, 0, Math.PI * 2); ctx.stroke();
    for (const s of this.segments) {
      if (Math.sin(s.angle) >= 0) {
        const rx = r * s.band; ctx.strokeStyle = s.isCobalt ? cobalt : fg; ctx.lineWidth = s.thickness + 1;
        ctx.beginPath(); ctx.ellipse(0, 0, rx, rx * 0.26, 0, Math.max(0, s.angle), Math.min(Math.PI, s.angle + s.len)); ctx.stroke();
      }
    }
    ctx.restore();
  }

  public destroy(): void {
    if (this.rafId !== null) cancelAnimationFrame(this.rafId);
    if (this.ro) this.ro.disconnect();
    window.removeEventListener('resize', this.onWinResize);
  }
}

export class BrutalistEarth {
  private ctx: CanvasRenderingContext2D;
  private rafId: number | null = null;
  private ro: ResizeObserver | null = null;
  private onWinResize: () => void;
  private width = 800;
  private height = 450;
  private time = 0;
  private paused = false;
  private isDark = true;
  private blocks = [
    { lon: 0.2, lat: -0.22, w: 0.42, h: 0.22 },
    { lon: 0.45, lat: 0.14, w: 0.22, h: 0.28 },
    { lon: 1.85, lat: -0.18, w: 0.34, h: 0.20 },
    { lon: 3.4, lat: -0.14, w: 0.56, h: 0.24 },
  ];

  constructor(private canvas: HTMLCanvasElement, options: BrutalistOptions = {}) {
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('2D context unavailable');
    this.ctx = ctx;
    this.isDark = options.isDark ?? true;
    this.canvas.style.pointerEvents = 'none';
    this.onWinResize = () => this.resize();
    if (typeof ResizeObserver !== 'undefined' && canvas.parentElement) {
      this.ro = new ResizeObserver(() => this.resize());
      this.ro.observe(canvas.parentElement);
    }
    window.addEventListener('resize', this.onWinResize);
    this.resize();
  }

  public setPolarity(isDark: boolean): void { this.isDark = isDark; }
  public pause(): void { this.paused = true; }
  public resume(): void { this.paused = false; this.start(); }

  public resize(): void {
    const p = this.canvas.parentElement;
    const rect = this.canvas.getBoundingClientRect();
    const w = (p ? p.clientWidth : 0) || rect.width || window.innerWidth || 800;
    const h = (p ? p.clientHeight : 0) || rect.height || window.innerHeight || 450;
    const dpr = Math.min(2, Math.max(1, window.devicePixelRatio || 1));
    this.width = w; this.height = h;
    this.canvas.width = Math.floor(w * dpr); this.canvas.height = Math.floor(h * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  public start(): void {
    this.paused = false;
    if (this.rafId !== null) return;
    const loop = () => { this.draw(); this.rafId = requestAnimationFrame(loop); };
    this.rafId = requestAnimationFrame(loop);
  }

  private draw(): void {
    if (!this.paused) this.time += 0.014;
    const { ctx, width: w, height: h, isDark, time } = this;
    const bg = isDark ? '#0a0a0a' : '#f4f4f0';
    const fg = isDark ? '#f4f4f0' : '#0a0a0a';
    const faint = isDark ? 'rgba(244,244,240,0.14)' : 'rgba(10,10,10,0.14)';
    const cobalt = '#002fa7';
    const cx = w * 0.5, cy = h * 0.5, R = Math.min(w, h) * 0.31;

    ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
    ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.clip();
    ctx.fillStyle = bg; ctx.fillRect(cx - R, cy - R, R * 2, R * 2);
    ctx.strokeStyle = faint; ctx.lineWidth = 1;
    for (let i = 0; i < 6; i++) {
      ctx.beginPath(); ctx.ellipse(cx, cy, Math.max(1, Math.abs(Math.cos((i / 6) * Math.PI + time * 0.28)) * R), R, 0, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.fillStyle = fg;
    for (const b of this.blocks) {
      const lon = (b.lon + time * 0.28) % (Math.PI * 2);
      if (Math.cos(lon) > -0.2) {
        const bw = R * b.w * Math.max(0.18, Math.abs(Math.cos(lon)));
        ctx.fillRect(cx + Math.sin(lon) * R * 0.85 - bw * 0.5, cy + b.lat * R - R * b.h * 0.5, bw, R * b.h);
      }
    }
    ctx.fillStyle = isDark ? 'rgba(244,244,240,0.14)' : 'rgba(10,10,10,0.18)';
    ctx.fillRect(cx, cy - R, R, R * 2);
    ctx.restore();

    ctx.strokeStyle = fg; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = cobalt; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.ellipse(cx, cy, R * 1.52, R * 0.38, -0.2, 0, Math.PI * 2); ctx.stroke();
  }

  public destroy(): void {
    if (this.rafId !== null) cancelAnimationFrame(this.rafId);
    if (this.ro) this.ro.disconnect();
    window.removeEventListener('resize', this.onWinResize);
  }
}

export class BrutalistSolarSystem {
  private ctx: CanvasRenderingContext2D;
  private rafId: number | null = null;
  private ro: ResizeObserver | null = null;
  private onWinResize: () => void;
  private width = 800;
  private height = 450;
  private time = 0;
  private paused = false;
  private isDark = true;
  private planets = [
    { orbit: 0.24, r: 4, speed: 1.4, a0: 0.4, kind: 'fg', ring: false },
    { orbit: 0.36, r: 6, speed: 1.0, a0: 2.1, kind: 'cobalt', ring: false },
    { orbit: 0.49, r: 7, speed: 0.72, a0: 4.2, kind: 'outline', ring: false },
    { orbit: 0.64, r: 10, speed: 0.45, a0: 5.5, kind: 'fg', ring: true },
  ];

  constructor(private canvas: HTMLCanvasElement, options: BrutalistOptions = {}) {
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('2D context unavailable');
    this.ctx = ctx;
    this.isDark = options.isDark ?? true;
    this.canvas.style.pointerEvents = 'none';
    this.onWinResize = () => this.resize();
    if (typeof ResizeObserver !== 'undefined' && canvas.parentElement) {
      this.ro = new ResizeObserver(() => this.resize());
      this.ro.observe(canvas.parentElement);
    }
    window.addEventListener('resize', this.onWinResize);
    this.resize();
  }

  public setPolarity(isDark: boolean): void { this.isDark = isDark; }
  public pause(): void { this.paused = true; }
  public resume(): void { this.paused = false; this.start(); }

  public resize(): void {
    const p = this.canvas.parentElement;
    const rect = this.canvas.getBoundingClientRect();
    const w = (p ? p.clientWidth : 0) || rect.width || window.innerWidth || 800;
    const h = (p ? p.clientHeight : 0) || rect.height || window.innerHeight || 450;
    const dpr = Math.min(2, Math.max(1, window.devicePixelRatio || 1));
    this.width = w; this.height = h;
    this.canvas.width = Math.floor(w * dpr); this.canvas.height = Math.floor(h * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  public start(): void {
    this.paused = false;
    if (this.rafId !== null) return;
    const loop = () => { this.draw(); this.rafId = requestAnimationFrame(loop); };
    this.rafId = requestAnimationFrame(loop);
  }

  private draw(): void {
    if (!this.paused) this.time += 0.015;
    const { ctx, width: w, height: h, isDark, time } = this;
    const bg = isDark ? '#0a0a0a' : '#f4f4f0';
    const fg = isDark ? '#f4f4f0' : '#0a0a0a';
    const faint = isDark ? 'rgba(244,244,240,0.14)' : 'rgba(10,10,10,0.14)';
    const cobalt = '#002fa7';
    const cx = w * 0.5, cy = h * 0.5, maxRx = Math.min(w * 0.42, h * 0.82), tiltY = 0.36;

    ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
    this.planets.forEach((pl, i) => {
      const rx = maxRx * (pl.orbit / 0.64);
      ctx.strokeStyle = faint; ctx.setLineDash(i % 2 === 1 ? [4, 4] : []);
      ctx.beginPath(); ctx.ellipse(cx, cy, rx, rx * tiltY, 0, 0, Math.PI * 2); ctx.stroke();
    });
    ctx.setLineDash([]);
    ctx.fillStyle = fg; ctx.beginPath(); ctx.arc(cx, cy, Math.min(w, h) * 0.075, 0, Math.PI * 2); ctx.fill();
    for (const pl of this.planets) {
      const rx = maxRx * (pl.orbit / 0.64), a = pl.a0 + time * pl.speed;
      const px = cx + Math.cos(a) * rx, py = cy + Math.sin(a) * rx * tiltY;
      ctx.fillStyle = pl.kind === 'cobalt' ? cobalt : fg;
      ctx.beginPath(); ctx.arc(px, py, pl.r, 0, Math.PI * 2); ctx.fill();
      if (pl.ring) {
        ctx.strokeStyle = cobalt; ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.ellipse(px, py, pl.r * 2.1, pl.r * 0.55, -0.25, 0, Math.PI * 2); ctx.stroke();
      }
    }
  }

  public destroy(): void {
    if (this.rafId !== null) cancelAnimationFrame(this.rafId);
    if (this.ro) this.ro.disconnect();
    window.removeEventListener('resize', this.onWinResize);
  }
}

export class BrutalistStars {
  private ctx: CanvasRenderingContext2D;
  private rafId: number | null = null;
  private ro: ResizeObserver | null = null;
  private onWinResize: () => void;
  private width = 800;
  private height = 450;
  private time = 0;
  private paused = false;
  private isDark = true;
  private stars: { rx: number; ry: number; kind: string; size: number; phase: number }[];
  private heroes = [{ rx: 0.22, ry: 0.30, label: 'S—01' }, { rx: 0.74, ry: 0.26, label: 'S—02' }];

  constructor(private canvas: HTMLCanvasElement, options: BrutalistOptions = {}) {
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('2D context unavailable');
    this.ctx = ctx;
    this.isDark = options.isDark ?? true;
    this.canvas.style.pointerEvents = 'none';
    this.stars = Array.from({ length: 68 }, (_, i) => ({
      rx: Math.random(), ry: Math.random(),
      kind: i % 5 === 0 ? 'diamond' : i % 3 === 0 ? 'plus' : 'square',
      size: 2.5 + (i % 4) * 1.1, phase: Math.random() * 10,
    }));
    this.onWinResize = () => this.resize();
    if (typeof ResizeObserver !== 'undefined' && canvas.parentElement) {
      this.ro = new ResizeObserver(() => this.resize());
      this.ro.observe(canvas.parentElement);
    }
    window.addEventListener('resize', this.onWinResize);
    this.resize();
  }

  public setPolarity(isDark: boolean): void { this.isDark = isDark; }
  public pause(): void { this.paused = true; }
  public resume(): void { this.paused = false; this.start(); }

  public resize(): void {
    const p = this.canvas.parentElement;
    const rect = this.canvas.getBoundingClientRect();
    const w = (p ? p.clientWidth : 0) || rect.width || window.innerWidth || 800;
    const h = (p ? p.clientHeight : 0) || rect.height || window.innerHeight || 450;
    const dpr = Math.min(2, Math.max(1, window.devicePixelRatio || 1));
    this.width = w; this.height = h;
    this.canvas.width = Math.floor(w * dpr); this.canvas.height = Math.floor(h * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  public start(): void {
    this.paused = false;
    if (this.rafId !== null) return;
    const loop = () => { this.draw(); this.rafId = requestAnimationFrame(loop); };
    this.rafId = requestAnimationFrame(loop);
  }

  private draw(): void {
    if (!this.paused) this.time += 0.018;
    const { ctx, width: w, height: h, isDark, time } = this;
    const bg = isDark ? '#0a0a0a' : '#f4f4f0';
    const fg = isDark ? '#f4f4f0' : '#0a0a0a';
    const faint = isDark ? 'rgba(244,244,240,0.14)' : 'rgba(10,10,10,0.14)';
    const cobalt = '#002fa7';

    ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = faint; ctx.lineWidth = 1; ctx.beginPath();
    for (let x = 0; x <= w; x += 48) { ctx.moveTo(x + 0.5, 0); ctx.lineTo(x + 0.5, h); }
    for (let y = 0; y <= h; y += 48) { ctx.moveTo(0, y + 0.5); ctx.lineTo(w, y + 0.5); }
    ctx.stroke();

    const tick = Math.floor(time * 2.5);
    for (const s of this.stars) {
      const snap = ((tick + Math.floor(s.phase)) % 4) === 0;
      const sx = s.rx * w, sy = s.ry * h, sz = snap ? s.size * 1.45 : s.size;
      ctx.fillStyle = snap ? fg : faint;
      ctx.fillRect(sx - sz * 0.5, sy - sz * 0.5, sz, sz);
    }

    for (const hs of this.heroes) {
      const hx = hs.rx * w, hy = hs.ry * h;
      ctx.strokeStyle = faint; ctx.setLineDash([4, 4]); ctx.beginPath();
      ctx.moveTo(hx, 0); ctx.lineTo(hx, h); ctx.moveTo(0, hy); ctx.lineTo(w, hy); ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = cobalt; ctx.beginPath();
      ctx.moveTo(hx, hy - 10); ctx.lineTo(hx + 10, hy); ctx.lineTo(hx, hy + 10); ctx.lineTo(hx - 10, hy);
      ctx.closePath(); ctx.fill();
    }
  }

  public destroy(): void {
    if (this.rafId !== null) cancelAnimationFrame(this.rafId);
    if (this.ro) this.ro.disconnect();
    window.removeEventListener('resize', this.onWinResize);
  }
}

function useBrutalistCanvas(
  Factory: new (canvas: HTMLCanvasElement, options?: BrutalistOptions) => { start(): void; destroy(): void },
  isDark = true
) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const instance = new Factory(canvas, { isDark });
    instance.start();
    return () => instance.destroy();
  }, [Factory, isDark]);
  return ref;
}

export function BrutalistBlackHoleWallpaper({ isDark = true }: BrutalistOptions) {
  const ref = useBrutalistCanvas(BrutalistBlackHole, isDark);
  return <canvas ref={ref} style={{ position: 'fixed', inset: 0, width: '100%', height: '100%', zIndex: 0, pointerEvents: 'none' }} />;
}

export function BrutalistEarthWallpaper({ isDark = true }: BrutalistOptions) {
  const ref = useBrutalistCanvas(BrutalistEarth, isDark);
  return <canvas ref={ref} style={{ position: 'fixed', inset: 0, width: '100%', height: '100%', zIndex: 0, pointerEvents: 'none' }} />;
}

export function BrutalistSolarSystemWallpaper({ isDark = true }: BrutalistOptions) {
  const ref = useBrutalistCanvas(BrutalistSolarSystem, isDark);
  return <canvas ref={ref} style={{ position: 'fixed', inset: 0, width: '100%', height: '100%', zIndex: 0, pointerEvents: 'none' }} />;
}

export function BrutalistStarsWallpaper({ isDark = true }: BrutalistOptions) {
  const ref = useBrutalistCanvas(BrutalistStars, isDark);
  return <canvas ref={ref} style={{ position: 'fixed', inset: 0, width: '100%', height: '100%', zIndex: 0, pointerEvents: 'none' }} />;
}
