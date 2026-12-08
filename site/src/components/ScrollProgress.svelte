<script lang="ts">
  import { onMount } from 'svelte';

  let progress = $state(0);

  onMount(() => {
    let rafId = 0;

    function updateProgress(): void {
      rafId = 0;
      const maxScroll = document.documentElement.scrollHeight - window.innerHeight;
      progress = maxScroll > 0 ? Math.min(1, Math.max(0, window.scrollY / maxScroll)) : 0;
    }

    function scheduleUpdate(): void {
      if (rafId === 0) {
        rafId = window.requestAnimationFrame(updateProgress);
      }
    }

    updateProgress();
    window.addEventListener('scroll', scheduleUpdate, { passive: true });
    window.addEventListener('resize', scheduleUpdate, { passive: true });

    return () => {
      if (rafId !== 0) {
        window.cancelAnimationFrame(rafId);
      }
      window.removeEventListener('scroll', scheduleUpdate);
      window.removeEventListener('resize', scheduleUpdate);
    };
  });
</script>

<div
  class="scroll-progress"
  style={`transform: scaleX(${progress});`}
  aria-hidden="true"
></div>

<style>
  .scroll-progress {
    position: fixed;
    top: 0;
    left: 0;
    right: 0;
    height: 6px;
    background-color: var(--accent-lime);
    transform-origin: 0 50%;
    will-change: transform;
    pointer-events: none;
    z-index: 100;
  }
</style>
