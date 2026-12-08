<script lang="ts">
  import {
    EXAMS_BODY,
    EXAMS_HEADING,
    EXAMS_SUBTITLE,
    PYTHON_BACKGROUND_SNIPPET,
    TEACHERS_BULLETS,
    TEACHERS_CTA_LABEL,
    TEACHERS_HEADING,
    TEACHERS_SUBTITLE,
  } from '../config';
  import { scrollText } from '../lib/scrollText';
  import { randomizedText } from '../lib/randomizedText';
</script>

<section id="for-teachers" class="teachers-exams-section" aria-labelledby="teachers-heading">
  <div class="python-backdrop" aria-hidden="true">
    <pre class="python-pre" use:randomizedText>{PYTHON_BACKGROUND_SNIPPET}</pre>
    <div class="python-fade"></div>
  </div>

  <div class="teachers-exams-inner">
    <div class="teachers-block">
      <h2 id="teachers-heading" class="section-heading" use:scrollText>{TEACHERS_HEADING}</h2>
      <p class="section-subtitle" use:scrollText={{ delay: 70 }}>{TEACHERS_SUBTITLE}</p>

      <ul class="feature-list">
        {#each TEACHERS_BULLETS as item, i}
          <li use:scrollText={{ delay: 110 + i * 60 }}>{item}</li>
        {/each}
      </ul>

      <div class="teachers-cta-wrap">
        <a class="cta-button teachers-cta" href="#contact-us">{TEACHERS_CTA_LABEL}</a>
      </div>
    </div>

    <div class="exams-block">
      <h2 class="section-heading" use:scrollText>{EXAMS_HEADING}</h2>
      <p class="section-subtitle" use:scrollText={{ delay: 70 }}>{EXAMS_SUBTITLE}</p>
      <p class="exams-body" use:scrollText={{ delay: 130 }}>{EXAMS_BODY}</p>
    </div>
  </div>
</section>

<style>
  .teachers-exams-section {
    position: relative;
    contain: layout style;
    padding: clamp(52px, 6vw, 88px) var(--gutter) clamp(56px, 6.2vw, 90px);
    overflow: hidden;
  }

  .teachers-exams-inner {
    position: relative;
    z-index: 2;
    max-width: var(--container-max);
    margin: 0 auto;
    display: flex;
    flex-direction: column;
    gap: clamp(44px, 5vw, 72px);
  }

  .teachers-cta-wrap {
    margin-top: clamp(28px, 3.5vw, 44px);
    display: flex;
    justify-content: center;
  }

  .teachers-cta {
    min-width: clamp(200px, 20vw, 270px);
    height: clamp(46px, 4vw, 56px);
    padding: 0 32px;
    font-size: clamp(0.95rem, 1.3vw, 1.15rem);
  }

  .exams-body {
    margin: clamp(18px, 2.2vw, 28px) 0 0;
    font-family: var(--font-sans);
    font-weight: 400;
    font-size: clamp(0.95rem, 1.28vw, 1.15rem);
    line-height: 1.55;
    color: var(--text-brand);
    max-width: 72ch;
  }

  .python-backdrop {
    position: absolute;
    top: 24px;
    right: max(0px, calc((100vw - 1440px) / 2));
    width: min(52vw, 620px);
    bottom: 24px;
    overflow: hidden;
    pointer-events: none;
    user-select: none;
    z-index: 1;
  }

  .python-pre {
    margin: 0;
    padding: 16px 24px;
    font-family: var(--font-mono);
    font-size: clamp(0.66rem, 0.86vw, 0.82rem);
    line-height: 1.55;
    color: var(--accent-lime);
    opacity: 0.45;
    white-space: pre;
  }

  .python-fade {
    position: absolute;
    inset: 0;
    background:
      linear-gradient(
        to right,
        var(--bg-canvas) 0%,
        rgba(20, 24, 20, 0.72) 32%,
        rgba(20, 24, 20, 0.18) 68%,
        var(--bg-canvas) 100%
      ),
      linear-gradient(
        to bottom,
        var(--bg-canvas) 0%,
        rgba(20, 24, 20, 0) 22%,
        rgba(20, 24, 20, 0) 76%,
        var(--bg-canvas) 100%
      );
  }

  @media (max-width: 900px) {
    .python-backdrop {
      opacity: 0.35;
      width: 100%;
    }
  }
</style>
