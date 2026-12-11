<script setup lang="ts">
import { RouterLink } from 'vue-router'
</script>

<template>
  <nav class="administration-nav" aria-label="Administration sections">
    <RouterLink :to="{ name: 'library.identities' }">
      <svg viewBox="0 0 20 20" aria-hidden="true">
        <circle cx="10" cy="6.5" r="3" />
        <path d="M4.5 17c.3-3.5 2.2-5.2 5.5-5.2s5.2 1.7 5.5 5.2" />
      </svg>
      Identities &amp; Access
    </RouterLink>
    <RouterLink :to="{ name: 'administration.object-kinds' }">
      <svg viewBox="0 0 20 20" aria-hidden="true">
        <rect x="3" y="3" width="6" height="6" rx="1.2" />
        <rect x="11" y="3" width="6" height="6" rx="1.2" />
        <rect x="3" y="11" width="6" height="6" rx="1.2" />
        <path d="M14 11v6M11 14h6" />
      </svg>
      Supported Object Kinds
    </RouterLink>
  </nav>
</template>

<style scoped>
.administration-nav {
  display: flex;
  width: fit-content;
  max-width: 100%;
  padding: 3px;
  overflow-x: auto;
  border: 1px solid var(--rule);
  border-radius: var(--radius-lg);
  background: var(--surface-sunk);
}

.administration-nav a {
  display: inline-flex;
  min-height: 36px;
  flex: none;
  align-items: center;
  gap: 7px;
  padding: 6px 11px;
  border: 1px solid transparent;
  border-radius: var(--radius);
  color: var(--ink-soft);
  font-size: 12px;
  font-weight: 600;
  text-decoration: none;
}

.administration-nav a:hover { color: var(--ink); }
.administration-nav a.router-link-active {
  border-color: var(--rule);
  background: var(--surface);
  color: var(--accent-strong);
  box-shadow: var(--shadow-sm);
}

.administration-nav svg {
  width: 15px;
  fill: none;
  stroke: currentColor;
  stroke-linecap: round;
  stroke-linejoin: round;
  stroke-width: 1.6;
}

@media (pointer: coarse) {
  .administration-nav a { min-height: 44px; }
}

@media (max-width: 560px) {
  .administration-nav {
    display: grid;
    width: 100%;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    overflow: visible;
  }

  .administration-nav a {
    min-width: 0;
    flex-direction: column;
    justify-content: center;
    gap: 4px;
    padding: 7px 5px;
    font-size: 10.5px;
    line-height: 1.2;
    text-align: center;
  }
}
</style>
