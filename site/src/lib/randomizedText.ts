import type { Action } from 'svelte/action';

const SCRAMBLE_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789{}[]();=<>+-*/_';

/**
 * Scrambles non-whitespace characters and progressively decodes back to the
 * original text using requestAnimationFrame whenever the element enters the viewport.
 */
export const randomizedText: Action<HTMLElement> = (node) => {
  const original = node.textContent ?? '';
  let rafId = 0;

  function stopAnimation(): void {
    if (rafId !== 0) {
      window.cancelAnimationFrame(rafId);
      rafId = 0;
    }
  }

  function runDecode(): void {
    stopAnimation();
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      node.textContent = original;
      return;
    }

    const total = original.length;
    if (total === 0) return;

    const durationMs = 2200;
    const stepMs = 45;
    const startTime = performance.now();
    let lastStep = -1;

    function tick(now: number): void {
      const elapsed = now - startTime;
      const step = Math.floor(elapsed / stepMs);
      if (step !== lastStep) {
        lastStep = step;
        const progress = Math.min(1, elapsed / durationMs);
        const resolvedCount = Math.floor(progress * total);
        let output = '';

        for (let i = 0; i < total; i += 1) {
          const ch = original[i];
          if (i < resolvedCount || /\s/.test(ch)) {
            output += ch;
          } else {
            output += SCRAMBLE_CHARS[Math.floor(Math.random() * SCRAMBLE_CHARS.length)];
          }
        }

        node.textContent = output;
      }

      if (elapsed < durationMs) {
        rafId = window.requestAnimationFrame(tick);
      } else {
        rafId = 0;
        node.textContent = original;
      }
    }

    rafId = window.requestAnimationFrame(tick);
  }

  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) {
          runDecode();
        } else {
          stopAnimation();
        }
      }
    },
    { threshold: 0.1 },
  );

  observer.observe(node);

  return {
    destroy() {
      stopAnimation();
      observer.disconnect();
      node.textContent = original;
    },
  };
};
