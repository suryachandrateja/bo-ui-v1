<script setup lang="ts">
import { RouterLink } from 'vue-router'
</script>

<template>
  <section class="template-home" aria-labelledby="design-heading">
    <header class="template-home__head">
      <p class="eyebrow">Model governance</p>
      <h1 id="design-heading">Design</h1>
      <p>
        Configure the business areas, reusable object templates, and relationship types that
        shape this bank’s operating model.
      </p>
    </header>

    <nav class="template-home__grid" aria-label="Design destinations">
      <RouterLink :to="{ name: 'templates.collections' }" class="template-home__card">
        <span class="template-home__mark template-home__mark--kind" aria-hidden="true">
          <svg viewBox="0 0 24 24">
            <rect x="4" y="5" width="16" height="4" rx="1" />
            <rect x="4" y="11" width="16" height="4" rx="1" />
            <rect x="4" y="17" width="16" height="2" rx="1" />
          </svg>
        </span>
        <div class="template-home__copy">
          <h2>Business areas</h2>
          <p>Define the object categories available in this client’s landscape.</p>
        </div>
        <svg class="template-home__arrow" viewBox="0 0 20 20" aria-hidden="true">
          <path d="m7 4 6 6-6 6" />
        </svg>
      </RouterLink>

      <RouterLink :to="{ name: 'templates.objects' }" class="template-home__card">
        <span class="template-home__mark" aria-hidden="true">
          <svg viewBox="0 0 24 24">
            <rect x="4" y="4" width="7" height="7" rx="1.5" />
            <rect x="13" y="4" width="7" height="7" rx="1.5" />
            <rect x="4" y="13" width="7" height="7" rx="1.5" />
            <path d="M16.5 13v7M13 16.5h7" />
          </svg>
        </span>
        <div class="template-home__copy">
          <h2>Object templates</h2>
          <p>Govern the fields and version rules shared by each kind of object.</p>
        </div>
        <svg class="template-home__arrow" viewBox="0 0 20 20" aria-hidden="true">
          <path d="m7 4 6 6-6 6" />
        </svg>
      </RouterLink>

      <RouterLink :to="{ name: 'templates.connections' }" class="template-home__card">
        <span class="template-home__mark template-home__mark--warm" aria-hidden="true">
          <svg viewBox="0 0 24 24">
            <path d="M9.5 14.5 14.5 9.5" />
            <path d="m7.5 16.5-1 1a3.5 3.5 0 0 1-5-5l3-3a3.5 3.5 0 0 1 5 0" />
            <path d="m16.5 7.5 1-1a3.5 3.5 0 0 1 5 5l-3 3a3.5 3.5 0 0 1-5 0" />
          </svg>
        </span>
        <div class="template-home__copy">
          <h2>Relationship types</h2>
          <p>Describe how business objects connect, depend on, and influence one another.</p>
        </div>
        <svg class="template-home__arrow" viewBox="0 0 20 20" aria-hidden="true">
          <path d="m7 4 6 6-6 6" />
        </svg>
      </RouterLink>
    </nav>
  </section>
</template>

<style scoped>
.template-home {
  display: flex;
  flex-direction: column;
  gap: 28px;
}

.template-home__head {
  display: flex;
  max-width: 72ch;
  flex-direction: column;
  gap: 6px;
}

.template-home__head h1 {
  font-size: 30px;
  letter-spacing: -0.025em;
}

.template-home__head > p:last-child {
  color: var(--ink-soft);
  font-size: 13.5px;
}

.template-home__grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 14px;
}

.template-home__card {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  align-items: center;
  gap: 14px;
  min-height: 132px;
  padding: 20px;
  border: 1px solid var(--rule);
  border-radius: 12px;
  background: var(--surface);
  color: var(--ink);
  box-shadow: var(--shadow-sm);
  text-decoration: none;
  transition: transform var(--duration) var(--ease), border-color var(--duration) var(--ease),
    box-shadow var(--duration) var(--ease);
}

.template-home__card:hover {
  transform: translateY(-2px);
  border-color: var(--accent-soft);
  box-shadow: var(--shadow);
}

.template-home__copy { min-width: 0; }

.template-home__card h2 {
  min-width: 0;
  font-size: 16px;
  line-height: 1.25;
}

.template-home__copy p {
  margin-top: 6px;
  color: var(--ink-soft);
  font-size: 11.5px;
  line-height: 1.45;
}

.template-home__mark {
  display: grid;
  place-items: center;
  width: 46px;
  height: 46px;
  border-radius: 12px;
  background: var(--accent-wash);
  color: var(--accent-strong);
}

.template-home__mark--warm {
  background: var(--warm-wash);
  color: var(--warm);
}

.template-home__mark--kind {
  background: var(--layer-kind-wash);
  color: var(--layer-kind);
}

.template-home__mark svg {
  width: 22px;
  fill: none;
  stroke: currentColor;
  stroke-linecap: round;
  stroke-linejoin: round;
  stroke-width: 1.5;
}

.template-home__arrow {
  width: 18px;
  fill: none;
  stroke: var(--ink-faint);
  stroke-linecap: round;
  stroke-linejoin: round;
  stroke-width: 1.6;
}

@media (max-width: 900px) {
  .template-home__grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}

@media (max-width: 620px) {
  .template-home { gap: 22px; }
  .template-home__head h1 { font-size: 26px; }
  .template-home__grid { grid-template-columns: 1fr; }
  .template-home__card { min-height: 112px; padding: 16px; }
}

@media (prefers-reduced-motion: reduce) {
  .template-home__card { transition: none; }
  .template-home__card:hover { transform: none; }
}
</style>
