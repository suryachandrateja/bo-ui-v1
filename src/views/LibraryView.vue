<script setup lang="ts">
import { RouterLink } from 'vue-router'
</script>

<template>
  <section class="library-home" aria-labelledby="library-heading">
    <header class="library-home__head">
      <h1 id="library-heading">Library</h1>
    </header>

    <nav class="library-home__grid" aria-label="Library destinations">
      <RouterLink :to="{ name: 'library.objects' }" class="library-home__card">
        <span class="library-home__mark" aria-hidden="true">
          <svg viewBox="0 0 24 24">
            <rect x="4" y="4" width="7" height="7" rx="1.5" />
            <rect x="13" y="4" width="7" height="7" rx="1.5" />
            <rect x="4" y="13" width="7" height="7" rx="1.5" />
            <rect x="13" y="13" width="7" height="7" rx="1.5" />
          </svg>
        </span>
        <h2>Business objects</h2>
        <svg class="library-home__arrow" viewBox="0 0 20 20" aria-hidden="true">
          <path d="m7 4 6 6-6 6" />
        </svg>
      </RouterLink>

      <RouterLink :to="{ name: 'library.connections' }" class="library-home__card">
        <span class="library-home__mark library-home__mark--warm" aria-hidden="true">
          <svg viewBox="0 0 24 24">
            <path d="M9.5 14.5 14.5 9.5" />
            <path d="m7.5 16.5-1 1a3.5 3.5 0 0 1-5-5l3-3a3.5 3.5 0 0 1 5 0" />
            <path d="m16.5 7.5 1-1a3.5 3.5 0 0 1 5 5l-3 3a3.5 3.5 0 0 1-5 0" />
          </svg>
        </span>
        <h2>Connections</h2>
        <svg class="library-home__arrow" viewBox="0 0 20 20" aria-hidden="true">
          <path d="m7 4 6 6-6 6" />
        </svg>
      </RouterLink>

      <RouterLink :to="{ name: 'library.identities' }" class="library-home__card">
        <span class="library-home__mark library-home__mark--kind" aria-hidden="true">
          <svg viewBox="0 0 24 24">
            <circle cx="12" cy="8" r="3.5" />
            <path d="M5.5 20c.4-4 2.6-6 6.5-6s6.1 2 6.5 6" />
          </svg>
        </span>
        <h2>Identity &amp; access</h2>
        <svg class="library-home__arrow" viewBox="0 0 20 20" aria-hidden="true">
          <path d="m7 4 6 6-6 6" />
        </svg>
      </RouterLink>

      <RouterLink :to="{ name: 'library.change-sets' }" class="library-home__card">
        <span class="library-home__mark library-home__mark--change" aria-hidden="true">
          <svg viewBox="0 0 24 24">
            <path d="M7 7h10M7 12h7M7 17h10" />
            <path d="m17 10 3 2-3 2" />
          </svg>
        </span>
        <h2>Change sets</h2>
        <svg class="library-home__arrow" viewBox="0 0 20 20" aria-hidden="true">
          <path d="m7 4 6 6-6 6" />
        </svg>
      </RouterLink>
    </nav>
  </section>
</template>

<style scoped>
.library-home {
  display: flex;
  flex-direction: column;
  gap: 28px;
}

.library-home__head h1 {
  font-size: 30px;
  letter-spacing: -0.025em;
}

.library-home__grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 14px;
}

.library-home__card {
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

.library-home__card:hover {
  transform: translateY(-2px);
  border-color: var(--accent-soft);
  box-shadow: var(--shadow);
}

.library-home__card h2 {
  min-width: 0;
  font-size: 16px;
  line-height: 1.25;
}

.library-home__mark {
  display: grid;
  place-items: center;
  width: 46px;
  height: 46px;
  border-radius: 12px;
  background: var(--accent-wash);
  color: var(--accent-strong);
}

.library-home__mark--warm { background: var(--warm-wash); color: var(--warm); }
.library-home__mark--kind { background: var(--layer-type-wash); color: var(--layer-kind); }
.library-home__mark--change { background: var(--allow-wash); color: var(--allow); }

.library-home__mark svg {
  width: 22px;
  fill: none;
  stroke: currentColor;
  stroke-linecap: round;
  stroke-linejoin: round;
  stroke-width: 1.5;
}

.library-home__arrow {
  width: 18px;
  fill: none;
  stroke: var(--ink-faint);
  stroke-linecap: round;
  stroke-linejoin: round;
  stroke-width: 1.6;
}

@media (max-width: 920px) {
  .library-home__grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}

@media (max-width: 620px) {
  .library-home { gap: 22px; }
  .library-home__head h1 { font-size: 26px; }
  .library-home__grid { grid-template-columns: 1fr; }
  .library-home__card { min-height: 112px; padding: 16px; }
}
</style>
