<script lang="ts">
  import { LEVELS_HEADING, LEVELS_LIST, LEVELS_SUBTITLE } from '../config';
  import { spotlightGroup } from '../lib/spotlight';
  import { scrollReveal } from '../lib/scrollReveal';
  import { scrollText } from '../lib/scrollText';
</script>

<section id="for-students" class="levels-section" aria-labelledby="levels-heading">
  <div class="levels-inner">
    <h2 id="levels-heading" class="section-heading" use:scrollText>{LEVELS_HEADING}</h2>
    <p class="section-subtitle" use:scrollText={{ delay: 80 }}>{LEVELS_SUBTITLE}</p>

    <div class="levels-stack" use:spotlightGroup>
      {#each LEVELS_LIST as level}
        {#if level.variant === 'outline'}
          <div class="level-row" use:scrollReveal>
            <div
              class="level-box level-box-outline spotlight-box"
              data-spotlight-item
              style={`--box-width: ${level.widthPercent}%;`}
            >
              <h3 class="level-title level-title-outline">{level.title}</h3>
              <p class="level-desc level-desc-outline">{level.description}</p>
            </div>
            <span class="level-num level-num-outline" aria-hidden="true">{level.number}</span>
          </div>
        {:else}
          <div
            class="level-box level-box-filled spotlight-box spotlight-box-filled"
            data-spotlight-item
            use:scrollReveal
          >
            <div class="level-filled-copy">
              <h3 class="level-title level-title-filled">{level.title}</h3>
              <p class="level-desc level-desc-filled">{level.description}</p>
            </div>
            <span class="level-num level-num-filled" aria-hidden="true">{level.number}</span>
          </div>
        {/if}
      {/each}
    </div>
  </div>
</section>

<style>
  .levels-section {
    contain: layout style;
    padding: clamp(44px, 5.2vw, 76px) var(--gutter) clamp(56px, 6.2vw, 90px);
  }

  .levels-inner {
    max-width: var(--container-max);
    margin: 0 auto;
  }

  .levels-stack {
    margin-top: clamp(24px, 3vw, 40px);
    display: flex;
    flex-direction: column;
    gap: clamp(16px, 2vw, 24px);
  }

  .level-row {
    display: flex;
    align-items: center;
    gap: clamp(20px, 3.2vw, 48px);
  }

  .level-box {
    padding: clamp(20px, 2.6vw, 32px) clamp(22px, 3vw, 36px);
    display: flex;
    flex-direction: column;
    justify-content: center;
  }

  .level-box-outline {
    width: var(--box-width);
    max-width: 100%;
    border: 1.5px solid var(--accent-lime);
    background-color: var(--bg-canvas);
  }

  .level-box-filled {
    width: 100%;
    background-color: var(--accent-lime);
    flex-direction: row;
    align-items: center;
    justify-content: space-between;
    gap: clamp(20px, 3.2vw, 48px);
  }

  .level-filled-copy {
    display: flex;
    flex-direction: column;
  }

  .level-title {
    margin: 0;
    font-family: var(--font-serif);
    font-weight: 700;
    font-size: clamp(1.35rem, 2.05vw, 1.85rem);
    line-height: 1.15;
  }

  .level-title-outline {
    color: var(--accent-lime);
  }

  .level-title-filled {
    color: var(--bg-canvas);
  }

  .level-desc {
    margin: 8px 0 0;
    font-family: var(--font-sans);
    font-weight: 400;
    font-size: clamp(0.95rem, 1.28vw, 1.15rem);
    line-height: 1.45;
  }

  .level-desc-outline {
    color: var(--text-brand);
  }

  .level-desc-filled {
    color: var(--bg-canvas);
  }

  .level-num {
    font-family: var(--font-mono);
    font-weight: 700;
    font-size: clamp(3rem, 5.8vw, 5.25rem);
    line-height: 0.95;
    letter-spacing: -0.02em;
    flex-shrink: 0;
  }

  .level-num-outline {
    color: var(--accent-lime);
  }

  .level-num-filled {
    color: var(--bg-canvas);
  }

  @media (max-width: 720px) {
    .level-box-outline {
      width: 100%;
    }

    .level-row {
      gap: 16px;
    }

    .level-num {
      font-size: 2.35rem;
    }
  }
</style>
