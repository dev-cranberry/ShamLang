<script lang="ts">
  import {
    BRAND_NAME,
    HERO_DEMO_LABEL,
    HERO_TAGLINE,
    PRIMARY_CTA_LABEL,
    SECONDARY_CTA_LABEL,
  } from '../config';
  import { scrollText } from '../lib/scrollText';
  import InteractiveDots from './InteractiveDots.svelte';
</script>

<section id="top" class="hero-section" aria-label={BRAND_NAME}>
  <InteractiveDots />
  <div class="hero-inner">
    <div
      id="try-it"
      class="demo-placeholder hover-jump"
      role="region"
      aria-label={HERO_DEMO_LABEL}
    >
      <span class="demo-placeholder-label">{HERO_DEMO_LABEL}</span>
    </div>

    <div class="hero-content">
      <h1 class="hero-title" use:scrollText>{BRAND_NAME}</h1>
      <p class="hero-tagline" use:scrollText={{ delay: 90 }}>{HERO_TAGLINE}</p>
      <div class="hero-actions">
        <a class="cta-button hero-cta-primary" href="#try-it">
          {PRIMARY_CTA_LABEL}
        </a>
        <a class="cta-button hero-cta-secondary" href="#how-it-works">
          {SECONDARY_CTA_LABEL}
        </a>
      </div>
    </div>
  </div>
</section>

<style>
  .hero-section {
    position: relative;
    contain: layout style;
    padding: clamp(24px, 3.2vw, 42px) var(--gutter) clamp(56px, 6.5vw, 92px);
    overflow: hidden;
  }

  .hero-inner {
    position: relative;
    z-index: 2;
    max-width: var(--container-max);
    margin: 0 auto;
    display: flex;
    flex-direction: column;
    align-items: center;
  }

  .demo-placeholder {
    width: 100%;
    min-height: clamp(190px, 21vw, 275px);
    border: 1.5px solid var(--accent-lime);
    background-color: var(--bg-canvas);
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 24px;
  }

  .demo-placeholder-label {
    font-family: var(--font-sans);
    font-weight: 400;
    font-size: clamp(1.1rem, 1.8vw, 1.5rem);
    color: var(--accent-lime);
    text-align: center;
  }

  .hero-content {
    margin-top: clamp(28px, 3.5vw, 48px);
    padding: 18px 32px;
    display: flex;
    flex-direction: column;
    align-items: center;
    text-align: center;
    max-width: 960px;
    background: radial-gradient(
      ellipse at center,
      var(--bg-canvas) 48%,
      rgba(20, 24, 20, 0.88) 74%,
      transparent 100%
    );
  }

  .hero-title {
    margin: 0;
    font-family: var(--font-serif);
    font-weight: 700;
    font-size: clamp(4rem, 8.2vw, 7.25rem);
    line-height: 1.02;
    letter-spacing: 0;
    color: var(--text-brand);
  }

  .hero-tagline {
    margin: clamp(10px, 1.4vw, 16px) 0 0;
    font-family: var(--font-serif);
    font-weight: 400;
    font-size: clamp(1.15rem, 2.05vw, 1.78rem);
    line-height: 1.38;
    letter-spacing: 0;
    color: var(--text-muted);
  }

  .hero-actions {
    margin-top: clamp(22px, 2.8vw, 32px);
    display: flex;
    align-items: center;
    justify-content: center;
    flex-wrap: wrap;
    gap: 12px;
  }

  .hero-cta-primary,
  .hero-cta-secondary {
    height: clamp(44px, 3.6vw, 52px);
    font-size: clamp(0.95rem, 1.3vw, 1.125rem);
    line-height: 1.4;
    padding: 0 28px;
  }

  .hero-cta-primary {
    min-width: clamp(136px, 12vw, 176px);
  }

  .hero-cta-secondary {
    min-width: clamp(190px, 18vw, 260px);
    background-color: var(--bg-canvas);
    color: var(--accent-lime);
    border: 2.5px solid var(--accent-lime);
  }

  .hero-cta-secondary:hover {
    background-color: rgba(126, 217, 87, 0.08);
    border-color: var(--accent-lime-hover);
    color: var(--accent-lime-hover);
  }
</style>
