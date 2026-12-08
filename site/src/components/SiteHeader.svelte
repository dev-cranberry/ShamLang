<script lang="ts">
  import { BRAND_NAME, HEADER_CTA_LABEL, NAV_LINKS } from '../config';

  let menuOpen = $state(false);

  function toggleMenu(): void {
    menuOpen = !menuOpen;
  }

  function closeMenu(): void {
    menuOpen = false;
  }
</script>

<header class="site-header">
  <div class="header-inner">
    <a class="brand-wordmark" href="#top">{BRAND_NAME}</a>

    <div class="header-right">
      <nav class="desktop-nav" aria-label="Primary navigation">
        {#each NAV_LINKS as item}
          <a class="nav-link" href={item.href}>{item.label}</a>
        {/each}
      </nav>

      <a class="cta-button header-cta" href="#try-it">{HEADER_CTA_LABEL}</a>

      <button
        type="button"
        class="menu-toggle"
        aria-expanded={menuOpen}
        aria-controls="mobile-nav"
        aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'}
        onclick={toggleMenu}
      >
        <span class="menu-bar"></span>
        <span class="menu-bar"></span>
        <span class="menu-bar"></span>
      </button>
    </div>
  </div>

  {#if menuOpen}
    <nav id="mobile-nav" class="mobile-nav" aria-label="Mobile navigation">
      {#each NAV_LINKS as item}
        <a class="nav-link mobile-nav-link" href={item.href} onclick={closeMenu}>
          {item.label}
        </a>
      {/each}
      <a class="cta-button mobile-cta" href="#try-it" onclick={closeMenu}>
        {HEADER_CTA_LABEL}
      </a>
    </nav>
  {/if}
</header>

<style>
  .site-header {
    width: 100%;
    border-bottom: 1.5px dotted var(--divider-dotted);
  }

  .header-inner {
    width: 100%;
    min-height: clamp(76px, 8.2vw, 112px);
    padding: 16px clamp(20px, 5vw, 72px) 16px clamp(20px, 3.2vw, 45px);
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 24px;
  }

  .brand-wordmark {
    font-family: var(--font-serif);
    font-weight: 700;
    font-size: clamp(2.15rem, 4.4vw, 3.75rem);
    line-height: 1;
    color: var(--text-brand);
    text-decoration: none;
    letter-spacing: 0;
    flex-shrink: 0;
  }

  .header-right {
    display: flex;
    align-items: center;
    gap: clamp(20px, 3.8vw, 54px);
  }

  .desktop-nav {
    display: flex;
    align-items: center;
    gap: clamp(20px, 5vw, 72px);
  }

  .nav-link {
    font-family: var(--font-sans);
    font-weight: 400;
    font-size: clamp(0.95rem, 1.3vw, 1.15rem);
    line-height: 1.4;
    color: var(--accent-lime);
    text-decoration: none;
    white-space: nowrap;
    transition: opacity 0.15s ease;
  }

  .nav-link:hover {
    opacity: 0.8;
  }

  .header-cta {
    min-width: clamp(112px, 11.8vw, 168px);
    height: clamp(40px, 3.5vw, 48px);
    padding: 0 24px;
    font-size: clamp(0.95rem, 1.3vw, 1.15rem);
    line-height: 1.4;
  }

  .menu-toggle {
    display: none;
    flex-direction: column;
    justify-content: center;
    gap: 5px;
    width: 40px;
    height: 40px;
    padding: 6px;
    background: transparent;
    border: 1px solid rgba(126, 217, 87, 0.4);
    border-radius: 0;
    cursor: pointer;
  }

  .menu-bar {
    display: block;
    width: 100%;
    height: 2px;
    background-color: var(--accent-lime);
  }

  .mobile-nav {
    display: none;
    flex-direction: column;
    align-items: flex-start;
    gap: 16px;
    padding: 16px 20px 24px;
    border-top: 1px dotted var(--divider-dotted);
  }

  @media (max-width: 960px) {
    .desktop-nav {
      gap: 20px;
    }

    .header-right {
      gap: 20px;
    }
  }

  @media (max-width: 768px) {
    .desktop-nav,
    .header-cta {
      display: none;
    }

    .menu-toggle {
      display: inline-flex;
    }

    .mobile-nav {
      display: flex;
    }

    .mobile-cta {
      min-width: 132px;
      height: 44px;
      padding: 0 24px;
      font-size: 1rem;
    }
  }
</style>
