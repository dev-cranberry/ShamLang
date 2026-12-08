import type { Action } from 'svelte/action';

/**
 * Tracks pointer coordinates across a container (throttled to 1 update per animation
 * frame with batched DOM reads/writes) and updates `--spot-x`, `--spot-y`, and
 * `--spot-opacity` on every `[data-spotlight-item]` child.
 */
export const spotlightGroup: Action<HTMLElement> = (node) => {
  let rafId = 0;
  let lastX = 0;
  let lastY = 0;

  function flushSpotlight(): void {
    rafId = 0;
    const items = node.querySelectorAll<HTMLElement>('[data-spotlight-item]');
    const rects: DOMRect[] = [];
    for (const item of items) {
      rects.push(item.getBoundingClientRect());
    }
    for (let i = 0; i < items.length; i += 1) {
      const item = items[i];
      const rect = rects[i];
      item.style.setProperty('--spot-x', `${lastX - rect.left}px`);
      item.style.setProperty('--spot-y', `${lastY - rect.top}px`);
      item.style.setProperty('--spot-opacity', '1');
    }
  }

  function handlePointerMove(event: PointerEvent): void {
    lastX = event.clientX;
    lastY = event.clientY;
    if (rafId === 0) {
      rafId = window.requestAnimationFrame(flushSpotlight);
    }
  }

  function handlePointerLeave(): void {
    if (rafId !== 0) {
      window.cancelAnimationFrame(rafId);
      rafId = 0;
    }
    const items = node.querySelectorAll<HTMLElement>('[data-spotlight-item]');
    for (const item of items) {
      item.style.setProperty('--spot-opacity', '0');
    }
  }

  node.addEventListener('pointermove', handlePointerMove, { passive: true });
  node.addEventListener('pointerleave', handlePointerLeave, { passive: true });

  return {
    destroy() {
      if (rafId !== 0) {
        window.cancelAnimationFrame(rafId);
      }
      node.removeEventListener('pointermove', handlePointerMove);
      node.removeEventListener('pointerleave', handlePointerLeave);
    },
  };
};
