<script lang="ts">
  import { onMount } from 'svelte';
  import Lenis from 'lenis';
  import DifferenceSection from './components/DifferenceSection.svelte';
  import HeroSection from './components/HeroSection.svelte';
  import HowItWorksSection from './components/HowItWorksSection.svelte';
  import LevelsSection from './components/LevelsSection.svelte';
  import ScrollProgress from './components/ScrollProgress.svelte';
  import SiteFooter from './components/SiteFooter.svelte';
  import SiteHeader from './components/SiteHeader.svelte';
  import TeachersExamsSection from './components/TeachersExamsSection.svelte';
  import TrustFaqSection from './components/TrustFaqSection.svelte';

  onMount(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      return;
    }

    const lenis = new Lenis({
      autoRaf: true,
      wheelMultiplier: 1.35,
      lerp: 0.12,
    });

    return () => {
      lenis.destroy();
    };
  });
</script>

<ScrollProgress />

<div class="page">
  <SiteHeader />

  <main>
    <HeroSection />
    <HowItWorksSection />
    <DifferenceSection />
    <LevelsSection />
    <TeachersExamsSection />
    <TrustFaqSection />
  </main>

  <SiteFooter />
</div>

<style>
  .page {
    min-height: 100vh;
    background-color: var(--bg-canvas);
    color: var(--text-brand);
  }
</style>
