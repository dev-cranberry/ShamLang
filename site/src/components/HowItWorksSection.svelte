<script lang="ts">
  import {
    C_BROKEN_SNIPPET,
    C_DIAGNOSTICS_SNIPPET,
    C_FIXED_SNIPPET,
    HOW_IT_WORKS_HEADING,
    HOW_IT_WORKS_STEPS,
  } from '../config';
  import { scrollText } from '../lib/scrollText';
  import { randomizedText } from '../lib/randomizedText';
</script>

<section id="how-it-works" class="how-section" aria-labelledby="how-heading">
  <div class="how-inner">
    <h2 id="how-heading" class="section-heading" use:scrollText>{HOW_IT_WORKS_HEADING}</h2>

    <div class="steps-grid">
      {#each HOW_IT_WORKS_STEPS as step, i}
        <article class="step-card">
          <p class="step-number" use:scrollText={{ delay: i * 80 }}>{step.number}</p>
          <h3 class="step-title" use:scrollText={{ delay: i * 80 + 60 }}>{step.title}</h3>
          <p class="step-description" use:scrollText={{ delay: i * 80 + 110 }}>{step.description}</p>
        </article>
      {/each}
    </div>
  </div>

  <div class="code-backdrop" aria-hidden="true">
    <div class="code-backdrop-grid">
      <pre class="code-col code-pre" use:randomizedText>{C_BROKEN_SNIPPET}</pre>

      <div class="code-col diag-col">
        {#each C_DIAGNOSTICS_SNIPPET as note}
          <p class="diag-line">{note}</p>
        {/each}
      </div>

      <pre class="code-col code-pre" use:randomizedText>{C_FIXED_SNIPPET}</pre>
    </div>
    <div class="code-fade-top"></div>
    <div class="code-fade-bottom"></div>
  </div>
</section>

<style>
  .how-section {
    position: relative;
    contain: layout style;
    padding-top: clamp(48px, 5.5vw, 80px);
    overflow: hidden;
  }

  .how-inner {
    position: relative;
    z-index: 2;
    max-width: var(--container-max);
    margin: 0 auto;
    padding: 0 var(--gutter);
  }

  .steps-grid {
    margin-top: clamp(20px, 2.6vw, 36px);
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: clamp(24px, 4vw, 56px);
  }

  .step-card {
    display: flex;
    flex-direction: column;
  }

  .step-number {
    margin: 0;
    font-family: var(--font-mono);
    font-weight: 700;
    font-size: clamp(3.5rem, 6.2vw, 5.75rem);
    line-height: 0.95;
    color: var(--accent-lime);
    letter-spacing: -0.02em;
  }

  .step-title {
    margin: clamp(14px, 2vw, 24px) 0 0;
    font-family: var(--font-sans);
    font-weight: 700;
    font-size: clamp(1rem, 1.35vw, 1.2rem);
    line-height: 1.35;
    color: var(--accent-lime);
  }

  .step-description {
    margin: 6px 0 0;
    font-family: var(--font-sans);
    font-weight: 400;
    font-size: clamp(0.95rem, 1.28vw, 1.15rem);
    line-height: 1.45;
    color: var(--text-brand);
    max-width: 30ch;
  }

  .code-backdrop {
    position: relative;
    margin-top: -12px;
    height: clamp(190px, 22vw, 270px);
    overflow: hidden;
    pointer-events: none;
    user-select: none;
  }

  .code-backdrop-grid {
    max-width: 1380px;
    margin: 0 auto;
    padding: 12px clamp(16px, 3vw, 48px) 0;
    display: grid;
    grid-template-columns: 1fr 1.05fr 1fr;
    gap: clamp(16px, 2.5vw, 36px);
    align-items: start;
  }

  .code-col {
    margin: 0;
    color: var(--accent-lime);
    opacity: 0.55;
    font-size: clamp(0.68rem, 0.85vw, 0.8rem);
    line-height: 1.48;
  }

  .code-pre {
    font-family: var(--font-mono);
    white-space: pre-wrap;
    word-break: break-word;
  }

  .diag-col {
    font-family: var(--font-sans);
    display: flex;
    flex-direction: column;
    gap: 12px;
    padding-top: 6px;
  }

  .diag-line {
    margin: 0;
  }

  .code-fade-top {
    position: absolute;
    inset: 0 0 auto 0;
    height: 75%;
    background: linear-gradient(
      to bottom,
      var(--bg-canvas) 0%,
      rgba(20, 24, 20, 0.88) 42%,
      rgba(20, 24, 20, 0.15) 100%
    );
  }

  .code-fade-bottom {
    position: absolute;
    inset: auto 0 0 0;
    height: 45%;
    background: linear-gradient(to top, var(--bg-canvas) 0%, rgba(20, 24, 20, 0) 100%);
  }

  @media (max-width: 820px) {
    .steps-grid {
      grid-template-columns: 1fr;
      gap: 32px;
    }

    .code-backdrop {
      height: 150px;
      margin-top: 12px;
    }

    .code-backdrop-grid {
      grid-template-columns: 1fr;
    }

    .diag-col,
    .code-pre:last-child {
      display: none;
    }
  }
</style>
