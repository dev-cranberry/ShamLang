<script lang="ts">
  import { onMount } from 'svelte';

  interface Props {
    backgroundColor?: string;
    dotColor?: string;
    gridSpacing?: number;
    animationSpeed?: number;
    baseDotSize?: number;
    removeWaveLine?: boolean;
  }

  let {
    backgroundColor = '#141814',
    dotColor = '#6B7E6B',
    gridSpacing = 28,
    animationSpeed = 0.005,
    baseDotSize = 1.1,
    removeWaveLine = true,
  }: Props = $props();

  let containerEl: HTMLDivElement | undefined;
  let canvasEl: HTMLCanvasElement | undefined;

  onMount(() => {
    const container = containerEl;
    const canvas = canvasEl;
    if (!container || !canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let time = 0;
    let rafId = 0;
    let isVisible = true;
    let cachedWidth = 0;
    let cachedHeight = 0;
    const mouse = { x: -9999, y: -9999 };
    let ripples: Array<{ x: number; y: number; time: number; intensity: number }> = [];
    let dots: Array<{
      originalX: number;
      originalY: number;
      phase: number;
    }> = [];

    const red = Number.parseInt(dotColor.slice(1, 3), 16);
    const green = Number.parseInt(dotColor.slice(3, 5), 16);
    const blue = Number.parseInt(dotColor.slice(5, 7), 16);

    function initializeDots(width: number, height: number): void {
      dots = [];
      const spacing = width < 640 ? Math.max(gridSpacing, 34) : gridSpacing;
      for (let x = spacing / 2; x < width; x += spacing) {
        for (let y = spacing / 2; y < height; y += spacing) {
          dots.push({
            originalX: x,
            originalY: y,
            phase: Math.random() * Math.PI * 2,
          });
        }
      }
    }

    function resizeCanvas(): void {
      if (!container || !canvas || !ctx) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      cachedWidth = container.clientWidth;
      cachedHeight = container.clientHeight;

      canvas.width = cachedWidth * dpr;
      canvas.height = cachedHeight * dpr;
      canvas.style.width = `${cachedWidth}px`;
      canvas.style.height = `${cachedHeight}px`;

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      initializeDots(cachedWidth, cachedHeight);
    }

    function getMouseInfluence(x: number, y: number): number {
      const dx = x - mouse.x;
      const dy = y - mouse.y;
      const distSq = dx * dx + dy * dy;
      const maxDistance = 150;
      if (distSq >= maxDistance * maxDistance) return 0;
      return 1 - Math.sqrt(distSq) / maxDistance;
    }

    function getRippleInfluence(x: number, y: number, currentTime: number): number {
      let totalInfluence = 0;
      for (const ripple of ripples) {
        const age = currentTime - ripple.time;
        const maxAge = 3000;
        if (age < maxAge) {
          const dx = x - ripple.x;
          const dy = y - ripple.y;
          const distance = Math.sqrt(dx * dx + dy * dy);
          const rippleRadius = (age / maxAge) * 300;
          const rippleWidth = 60;
          if (Math.abs(distance - rippleRadius) < rippleWidth) {
            const rippleStrength = (1 - age / maxAge) * ripple.intensity;
            const proximity = 1 - Math.abs(distance - rippleRadius) / rippleWidth;
            totalInfluence += rippleStrength * proximity;
          }
        }
      }
      return Math.min(totalInfluence, 2);
    }

    function drawFrame(): void {
      rafId = 0;
      if (!ctx || !isVisible) return;
      time += animationSpeed;
      const currentTime = Date.now();
      const width = cachedWidth;
      const height = cachedHeight;

      ctx.fillStyle = backgroundColor;
      ctx.fillRect(0, 0, width, height);

      for (const dot of dots) {
        const mouseInfluence = reducedMotion ? 0 : getMouseInfluence(dot.originalX, dot.originalY);
        const rippleInfluence = reducedMotion
          ? 0
          : getRippleInfluence(dot.originalX, dot.originalY, currentTime);
        const totalInfluence = mouseInfluence + rippleInfluence;

        const wave = reducedMotion ? 0 : Math.sin(time + dot.phase) * 0.25;
        const dotSize = Math.max(0.6, baseDotSize + totalInfluence * 2.4 + wave);
        const opacity = Math.min(
          0.85,
          Math.max(
            0.22,
            0.35 +
              totalInfluence * 0.45 +
              (reducedMotion ? 0 : Math.abs(Math.sin(time * 0.5 + dot.phase)) * 0.1),
          ),
        );

        ctx.beginPath();
        ctx.arc(dot.originalX, dot.originalY, dotSize, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(${red}, ${green}, ${blue}, ${opacity})`;
        ctx.fill();
      }

      if (!removeWaveLine && !reducedMotion) {
        for (const ripple of ripples) {
          const age = currentTime - ripple.time;
          const maxAge = 3000;
          if (age < maxAge) {
            const progress = age / maxAge;
            const radius = progress * 300;
            const alpha = (1 - progress) * 0.25 * ripple.intensity;

            ctx.beginPath();
            ctx.strokeStyle = `rgba(${red}, ${green}, ${blue}, ${alpha})`;
            ctx.lineWidth = 1.5;
            ctx.arc(ripple.x, ripple.y, radius, 0, Math.PI * 2);
            ctx.stroke();
          }
        }
      }

      if (!reducedMotion) {
        rafId = window.requestAnimationFrame(drawFrame);
      }
    }

    function handleMouseMove(e: MouseEvent): void {
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      mouse.x = e.clientX - rect.left;
      mouse.y = e.clientY - rect.top;
    }

    function handleMouseDown(e: MouseEvent): void {
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      if (
        e.clientX < rect.left ||
        e.clientX > rect.right ||
        e.clientY < rect.top ||
        e.clientY > rect.bottom
      ) {
        return;
      }
      const now = Date.now();
      ripples.push({
        x: e.clientX - rect.left,
        y: e.clientY - rect.top,
        time: now,
        intensity: 2,
      });
      ripples = ripples.filter((r) => now - r.time < 3000);
    }

    resizeCanvas();
    drawFrame();

    const visibilityObserver = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          isVisible = entry.isIntersecting;
          if (isVisible && !reducedMotion && rafId === 0) {
            rafId = window.requestAnimationFrame(drawFrame);
          } else if (!isVisible && rafId !== 0) {
            window.cancelAnimationFrame(rafId);
            rafId = 0;
          }
        }
      },
      { threshold: 0 },
    );
    visibilityObserver.observe(container);

    const resizeObserver = new ResizeObserver(resizeCanvas);
    resizeObserver.observe(container);

    window.addEventListener('mousemove', handleMouseMove, { passive: true });
    window.addEventListener('mousedown', handleMouseDown, { passive: true });

    return () => {
      visibilityObserver.disconnect();
      resizeObserver.disconnect();
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mousedown', handleMouseDown);
      if (rafId !== 0) {
        window.cancelAnimationFrame(rafId);
      }
      ripples = [];
      dots = [];
    };
  });
</script>

<div bind:this={containerEl} class="interactive-dots" aria-hidden="true">
  <canvas bind:this={canvasEl} class="interactive-dots-canvas"></canvas>
</div>

<style>
  .interactive-dots {
    position: absolute;
    inset: 0 0 112px 0;
    width: 100%;
    height: calc(100% - 112px);
    overflow: hidden;
    pointer-events: none;
    z-index: 0;
    -webkit-mask-image: linear-gradient(to bottom, #000 0%, #000 65%, transparent 100%);
    mask-image: linear-gradient(to bottom, #000 0%, #000 65%, transparent 100%);
  }

  .interactive-dots-canvas {
    display: block;
    width: 100%;
    height: 100%;
  }
</style>
