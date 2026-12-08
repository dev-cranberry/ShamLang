import type { Action } from 'svelte/action';

export interface ScrollTextOptions {
  delay?: number;
}

let sharedObserver: IntersectionObserver | null = null;
let observedCount = 0;

function getSharedObserver(): IntersectionObserver {
  if (!sharedObserver) {
    sharedObserver = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          entry.target.classList.toggle('is-visible', entry.isIntersecting);
        }
      },
      { threshold: 0.12, rootMargin: '0px 0px -32px 0px' },
    );
  }
  return sharedObserver;
}

/**
 * Reveals text with a blur-to-sharp, fade-in, and upward slide transition
 * whenever it enters the viewport, using a single shared IntersectionObserver.
 */
export const scrollText: Action<HTMLElement, ScrollTextOptions | undefined> = (
  node,
  options = {},
) => {
  node.classList.add('scroll-text');
  if (options.delay) {
    node.style.transitionDelay = `${options.delay}ms`;
  }

  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    node.classList.add('is-visible');
    return {};
  }

  const observer = getSharedObserver();
  observer.observe(node);
  observedCount += 1;

  return {
    destroy() {
      observer.unobserve(node);
      observedCount -= 1;
      if (observedCount <= 0 && sharedObserver) {
        sharedObserver.disconnect();
        sharedObserver = null;
        observedCount = 0;
      }
      node.classList.remove('scroll-text', 'is-visible');
      node.style.transitionDelay = '';
    },
  };
};
