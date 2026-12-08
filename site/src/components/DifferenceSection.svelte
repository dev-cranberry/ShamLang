<script lang="ts">
  import {
    BRAND_NAME,
    DIFFERENCE_COMPETITOR_HEADER,
    DIFFERENCE_HEADING,
    DIFFERENCE_ROWS,
    MANIFESTO_TAGLINE,
  } from '../config';
  import { scrollText } from '../lib/scrollText';
  import InteractiveDots from './InteractiveDots.svelte';
</script>

<section id="what-is-arche" class="difference-section" aria-labelledby="difference-heading">
  <InteractiveDots />
  <div class="difference-inner">
    <h2 id="difference-heading" class="section-heading" use:scrollText>{DIFFERENCE_HEADING}</h2>

    <div class="comparison-wrap">
      <table class="comparison-table">
        <thead>
          <tr>
            <th scope="col" class="col-competitor col-header-competitor">
              {DIFFERENCE_COMPETITOR_HEADER}
            </th>
            <th scope="col" class="col-arche col-header-arche">{BRAND_NAME}</th>
          </tr>
        </thead>
        <tbody>
          {#each DIFFERENCE_ROWS as row}
            <tr>
              <td class="col-competitor">{row.competitor}</td>
              <td class="col-arche">{row.arche}</td>
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
  </div>

  <div class="grid-banner">
    <p class="manifesto-text" use:scrollText>{MANIFESTO_TAGLINE}</p>
  </div>
</section>

<style>
  .difference-section {
    position: relative;
    contain: layout style;
    overflow: hidden;
    padding-top: clamp(48px, 5.5vw, 80px);
  }

  .difference-inner {
    position: relative;
    z-index: 1;
    max-width: var(--container-max);
    margin: 0 auto;
    padding: 0 var(--gutter);
  }

  .comparison-wrap {
    margin-top: clamp(28px, 3.6vw, 48px);
    width: 100%;
    overflow-x: auto;
    background-color: var(--bg-canvas);
  }

  .comparison-table {
    width: 100%;
    border-collapse: collapse;
    table-layout: fixed;
    border: 1px dotted var(--divider-dotted);
  }

  .comparison-table th,
  .comparison-table td {
    width: 50%;
    padding: clamp(14px, 1.9vw, 22px) clamp(16px, 2.5vw, 32px);
    text-align: center;
    border: 1px dotted var(--divider-dotted);
    vertical-align: middle;
  }

  .col-competitor {
    font-family: var(--font-sans);
    font-weight: 400;
    font-size: clamp(0.95rem, 1.3vw, 1.15rem);
    color: var(--text-muted);
  }

  .col-header-competitor {
    font-weight: 700;
    font-size: clamp(1.1rem, 1.75vw, 1.5rem);
    color: var(--text-muted);
  }

  .col-arche {
    font-family: var(--font-sans);
    font-weight: 400;
    font-size: clamp(0.95rem, 1.3vw, 1.15rem);
    color: var(--text-brand);
  }

  .col-header-arche {
    font-family: var(--font-serif);
    font-weight: 700;
    font-size: clamp(1.6rem, 2.8vw, 2.5rem);
    line-height: 1.05;
    color: var(--text-brand);
  }

  .grid-banner {
    position: relative;
    margin-top: clamp(44px, 5.2vw, 72px);
    min-height: clamp(120px, 13vw, 172px);
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 28px var(--gutter);
    background-color: var(--bg-canvas);
    background-image:
      linear-gradient(to right, rgba(126, 217, 87, 0.12) 1px, transparent 1px),
      linear-gradient(to bottom, rgba(126, 217, 87, 0.12) 1px, transparent 1px);
    background-size: 28px 28px;
    background-position: center center;
    overflow: hidden;
  }

  .grid-banner::before {
    content: '';
    position: absolute;
    inset: 0;
    background:
      linear-gradient(
        to bottom,
        var(--bg-canvas) 0%,
        rgba(20, 24, 20, 0) 26%,
        rgba(20, 24, 20, 0) 74%,
        var(--bg-canvas) 100%
      ),
      linear-gradient(
        to right,
        var(--bg-canvas) 0%,
        rgba(20, 24, 20, 0) 14%,
        rgba(20, 24, 20, 0) 86%,
        var(--bg-canvas) 100%
      );
    pointer-events: none;
  }

  .manifesto-text {
    position: relative;
    z-index: 1;
    margin: 0;
    font-family: var(--font-serif);
    font-style: italic;
    font-weight: 400;
    font-size: clamp(1.4rem, 2.3vw, 2rem);
    line-height: 1.3;
    color: var(--accent-lime);
    text-align: center;
  }
</style>
