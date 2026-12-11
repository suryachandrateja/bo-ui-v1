<script setup lang="ts">
import { RouterLink } from 'vue-router'
</script>

<template>
  <section class="template-home" aria-labelledby="design-heading">
    <header class="template-home__head">
      <p class="eyebrow">Bank grammar</p>
      <h1 id="design-heading">Design</h1>
      <p>
        Define the bank's reusable business model, classifications, presentation, and release rules.
      </p>
    </header>

    <div class="template-home__section-head">
      <div>
        <p class="eyebrow">Model definitions</p>
        <h2>Define business objects and their connections</h2>
      </div>
      <p>These definitions determine what teams can create in Landscape.</p>
    </div>

    <nav class="template-home__grid" aria-label="Core model destinations">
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
          <h2>Object Types</h2>
          <p>Define fields and business classification requirements shared by each type of object.</p>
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
          <h2>Relationship Definitions</h2>
          <p>Define structural connections, cardinality, and version dependency behavior.</p>
        </div>
        <svg class="template-home__arrow" viewBox="0 0 20 20" aria-hidden="true">
          <path d="m7 4 6 6-6 6" />
        </svg>
      </RouterLink>
    </nav>

    <div class="template-home__section-head">
      <div>
        <p class="eyebrow">Governance</p>
        <h2>Govern meaning, views, and change</h2>
      </div>
      <p>Configure reusable classification values, saved views, and release controls.</p>
    </div>

    <nav class="template-home__grid" aria-label="Governance destinations">
      <RouterLink :to="{ name: 'templates.classifications' }" class="template-home__card">
        <span class="template-home__mark template-home__mark--classification" aria-hidden="true">
          <svg viewBox="0 0 24 24">
            <path d="M4 6h9M4 12h13M4 18h7" />
            <circle cx="17" cy="6" r="2" /><circle cx="20" cy="18" r="2" />
          </svg>
        </span>
        <div class="template-home__copy">
          <h2>Business Classifications</h2>
          <p>Manage dimensions and values that describe business object revisions.</p>
        </div>
        <svg class="template-home__arrow" viewBox="0 0 20 20" aria-hidden="true"><path d="m7 4 6 6-6 6" /></svg>
      </RouterLink>

      <RouterLink :to="{ name: 'templates.views' }" class="template-home__card">
        <span class="template-home__mark template-home__mark--lens" aria-hidden="true">
          <svg viewBox="0 0 24 24">
            <path d="M2.5 12s3.4-6 9.5-6 9.5 6 9.5 6-3.4 6-9.5 6-9.5-6-9.5-6Z" />
            <circle cx="12" cy="12" r="2.8" />
          </svg>
        </span>
        <div class="template-home__copy">
          <h2>Views</h2>
          <p>Compose audience classifications into reusable ways to present the same landscape.</p>
        </div>
        <svg class="template-home__arrow" viewBox="0 0 20 20" aria-hidden="true"><path d="m7 4 6 6-6 6" /></svg>
      </RouterLink>

      <RouterLink :to="{ name: 'templates.metadata-policies' }" class="template-home__card">
        <span class="template-home__mark template-home__mark--policy" aria-hidden="true">
          <svg viewBox="0 0 24 24">
            <path d="M12 3 20 6v5c0 5-3.1 8.3-8 10-4.9-1.7-8-5-8-10V6l8-3Z" />
            <path d="m8.5 12 2.2 2.2 4.8-5" />
          </svg>
        </span>
        <div class="template-home__copy">
          <h2>Governance Policies</h2>
          <p>Configure bank-owned release gates and advisory checks for governed changes.</p>
        </div>
        <svg class="template-home__arrow" viewBox="0 0 20 20" aria-hidden="true"><path d="m7 4 6 6-6 6" /></svg>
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

.template-home__section-head {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 24px;
  margin-bottom: -14px;
}

.template-home__section-head h2 {
  margin-top: 3px;
  font-size: 18px;
}

.template-home__section-head > p {
  max-width: 58ch;
  color: var(--ink-faint);
  font-size: 11.5px;
  text-align: right;
}

.template-home__section-head--overlays { margin-top: 8px; }

.template-home__grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 14px;
}

.template-home__grid--overlays { grid-template-columns: repeat(2, minmax(0, 1fr)); }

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

.template-home__mark--audience {
  background: var(--layer-type-wash);
  color: var(--layer-type);
}

.template-home__mark--lens {
  background: var(--accent-wash);
  color: var(--accent-strong);
}

.template-home__mark--classification {
  background: var(--layer-type-wash);
  color: var(--layer-type);
}

.template-home__mark--capability {
  background: var(--allow-wash);
  color: var(--allow);
}

.template-home__mark--policy {
  background: var(--warm-wash);
  color: var(--warm);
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
  .template-home__section-head { align-items: flex-start; flex-direction: column; gap: 4px; }
  .template-home__section-head > p { text-align: left; }
  .template-home__grid { grid-template-columns: 1fr; }
  .template-home__card { min-height: 112px; padding: 16px; }
}

@media (prefers-reduced-motion: reduce) {
  .template-home__card { transition: none; }
  .template-home__card:hover { transform: none; }
}
</style>
