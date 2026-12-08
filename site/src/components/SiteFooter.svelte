<script lang="ts">
  import { FOOTER_TEXT } from '../config';
</script>

<footer id="contact-us" class="site-footer">
  <p class="footer-label">{FOOTER_TEXT}</p>
</footer>

<style>
  .site-footer {
    width: 100%;
    border-top: 2px solid var(--accent-lime);
    padding: clamp(28px, 3.6vw, 44px) var(--gutter);
    display: flex;
    align-items: center;
    justify-content: center;
  }

  .footer-label {
    margin: 0;
    font-family: var(--font-mono);
    font-weight: 400;
    font-size: clamp(1rem, 1.5vw, 1.35rem);
    letter-spacing: 0.08em;
    color: var(--accent-lime);
    text-align: center;
  }
</style>
