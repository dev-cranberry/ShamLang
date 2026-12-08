<script lang="ts">
  import { slide } from 'svelte/transition';
  import { spotlightGroup } from '../lib/spotlight';
  import { scrollText } from '../lib/scrollText';
  import {
    FAQ_HEADING,
    FAQ_ITEMS,
    TRUST_BULLETS,
    TRUST_HEADING,
    TRUST_SUBTITLE,
  } from '../config';

  let openIndex = $state<number | null>(null);

  function toggleFaq(index: number): void {
    openIndex = openIndex === index ? null : index;
  }
</script>

<section class="trust-faq-section" aria-labelledby="trust-heading">
  <div class="trust-faq-inner">
    <div class="trust-block">
      <h2 id="trust-heading" class="section-heading" use:scrollText>{TRUST_HEADING}</h2>
      <p class="section-subtitle" use:scrollText={{ delay: 70 }}>{TRUST_SUBTITLE}</p>

      <ul class="feature-list">
        {#each TRUST_BULLETS as item, i}
          <li use:scrollText={{ delay: 110 + i * 60 }}>{item}</li>
        {/each}
      </ul>
    </div>

    <div id="faq" class="faq-block">
      <h2 class="faq-heading" use:scrollText>{FAQ_HEADING}</h2>

      <div class="faq-list" use:spotlightGroup>
        {#each FAQ_ITEMS as item, index}
          {@const isOpen = openIndex === index}
          <div class="faq-item spotlight-box hover-jump" data-spotlight-item>
            <button
              type="button"
              class="faq-trigger"
              aria-expanded={isOpen}
              aria-controls={`faq-panel-${index}`}
              onclick={() => toggleFaq(index)}
            >
              <span class="faq-question">{item.question}</span>
              <svg
                class:chevron-open={isOpen}
                class="faq-chevron"
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="1.75"
                stroke-linecap="round"
                stroke-linejoin="round"
                aria-hidden="true"
              >
                <polyline points="6 9 12 15 18 9"></polyline>
              </svg>
            </button>

            {#if isOpen}
              <div id={`faq-panel-${index}`} class="faq-answer" transition:slide={{ duration: 350 }}>
                <svg
                  class="faq-divider-svg"
                  viewBox="0 0 1000 2"
                  preserveAspectRatio="none"
                  aria-hidden="true"
                >
                  <path class="faq-divider-path" d="M 0 1 L 1000 1" pathLength="1" />
                </svg>
                <p>{item.answer}</p>
              </div>
            {/if}
          </div>
        {/each}
      </div>
    </div>
  </div>
</section>

<style>
  .trust-faq-section {
    contain: layout style;
    padding: clamp(52px, 6vw, 88px) var(--gutter) clamp(56px, 6.2vw, 90px);
  }

  .trust-faq-inner {
    max-width: var(--container-max);
    margin: 0 auto;
  }

  .faq-block {
    margin-top: clamp(20px, 2.5vw, 32px);
  }

  .faq-heading {
    margin: 0 0 10px;
    font-family: var(--font-serif);
    font-weight: 400;
    font-size: clamp(1.85rem, 3vw, 2.75rem);
    line-height: 1.05;
    color: var(--accent-lime);
    text-align: right;
  }

  .faq-list {
    display: flex;
    flex-direction: column;
    gap: 14px;
  }

  .faq-item {
    border: 1px solid var(--border-muted);
    background-color: var(--bg-canvas);
  }

  .faq-trigger {
    width: 100%;
    padding: clamp(16px, 1.9vw, 22px) clamp(18px, 2.2vw, 26px);
    background: transparent;
    border: none;
    color: var(--text-muted);
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
    text-align: left;
    cursor: pointer;
    transition: color 0.15s ease;
  }

  .faq-trigger:hover {
    color: var(--text-brand);
  }

  .faq-trigger:focus-visible {
    outline: 2px solid var(--text-brand);
    outline-offset: -2px;
  }

  .faq-question {
    font-family: var(--font-sans);
    font-weight: 400;
    font-size: clamp(0.95rem, 1.28vw, 1.125rem);
    line-height: 1.4;
  }

  .faq-chevron {
    flex-shrink: 0;
    transition: transform 0.18s ease;
  }

  .chevron-open {
    transform: rotate(180deg);
  }

  .faq-answer {
    padding: 0 clamp(18px, 2.2vw, 26px) clamp(16px, 1.9vw, 22px);
  }

  .faq-divider-svg {
    display: block;
    width: 100%;
    height: 2px;
    overflow: visible;
  }

  .faq-divider-path {
    fill: none;
    stroke: var(--accent-lime);
    stroke-width: 1.5;
    stroke-dasharray: 1;
    stroke-dashoffset: 1;
    animation: faq-draw-path 2s cubic-bezier(0.22, 1, 0.36, 1) forwards;
  }

  @keyframes faq-draw-path {
    from {
      stroke-dashoffset: 1;
    }
    to {
      stroke-dashoffset: 0;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .faq-divider-path {
      animation: none;
      stroke-dashoffset: 0;
    }
  }

  .faq-answer p {
    margin: 14px 0 0;
    font-family: var(--font-sans);
    font-weight: 400;
    font-size: clamp(0.92rem, 1.2vw, 1.05rem);
    line-height: 1.55;
    color: var(--text-brand);
  }
</style>
