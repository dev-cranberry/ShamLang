import type { Action } from 'svelte/action';

const trackedNodes = new Set<HTMLElement>();
let rafId = 0;
let listenersAttached = false;

function updateAll(): void {
  rafId = 0;
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const viewportHeight = window.innerHeight;
  const scrollHeight = document.documentElement.scrollHeight;
  const scrollY = window.scrollY;

  for (const node of trackedNodes) {
    if (reducedMotion) {
      node.style.clipPath = 'inset(0% 0% 0% 0%)';
      continue;
    }

    const rect = node.getBoundingClientRect();
    if (scrollY + viewportHeight >= scrollHeight - 2) {
      node.style.clipPath = 'inset(0% 0% 0% 0%)';
      continue;
    }

    const startY = viewportHeight;
    const endY = viewportHeight - rect.height;

    const span = startY - endY;
    const raw = span > 0 ? (startY - rect.top) / span : 1;
    const progress = Math.min(1, Math.max(0, raw));
    const insetX = (1 - progress) * 50;

    node.style.clipPath = `inset(0% ${insetX.toFixed(2)}% 0% ${insetX.toFixed(2)}%)`;
  }
}

function scheduleUpdate(): void {
  if (rafId === 0) {
    rafId = window.requestAnimationFrame(updateAll);
  }
}

function attachListeners(): void {
  if (listenersAttached) return;
  listenersAttached = true;
  window.addEventListener('scroll', scheduleUpdate, { passive: true });
  window.addEventListener('resize', scheduleUpdate, { passive: true });
}

function detachListenersIfIdle(): void {
  if (!listenersAttached || trackedNodes.size > 0) return;
  listenersAttached = false;
  if (rafId !== 0) {
    window.cancelAnimationFrame(rafId);
    rafId = 0;
  }
  window.removeEventListener('scroll', scheduleUpdate);
  window.removeEventListener('resize', scheduleUpdate);
}

/**
 * Reveals an element horizontally from the center (`inset(0% 50% 0% 50%)` to
 * `inset(0% 0% 0% 0%)`) as it scrolls from the bottom of the viewport to center.
 */
export const scrollReveal: Action<HTMLElement> = (node) => {
  node.style.willChange = 'clip-path';
  trackedNodes.add(node);
  attachListeners();
  scheduleUpdate();

  return {
    destroy() {
      trackedNodes.delete(node);
      node.style.clipPath = '';
      node.style.willChange = '';
      detachListenersIfIdle();
    },
  };
};
