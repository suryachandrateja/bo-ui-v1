<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink, useRoute } from 'vue-router'

const route = useRoute()

const activeSection = computed(() => {
  const name = String(route.name ?? '')
  if (name === 'data-platform.source') return 'sources'
  if (name.startsWith('data-platform.rule')) return 'decisions'
  if (name === 'data-platform.product') return 'outputs'
  if (route.hash === '#sources') return 'sources'
  if (route.hash === '#decisions') return 'decisions'
  if (route.hash === '#outputs') return 'outputs'
  return 'overview'
})

const destinations = [
  { section: 'overview', label: 'Overview', to: { name: 'data-platform' } },
  { section: 'sources', label: 'Sources', to: { name: 'data-platform', hash: '#sources' } },
  { section: 'decisions', label: 'Rules', to: { name: 'data-platform.rules' } },
  { section: 'outputs', label: 'Outputs', to: { name: 'data-platform', hash: '#outputs' } },
]
</script>

<template>
  <nav class="data-platform-nav" aria-label="Data Platform sections">
    <RouterLink
      v-for="destination in destinations"
      :key="destination.section"
      :to="destination.to"
      class="data-platform-nav__link"
      :class="{ 'data-platform-nav__link--active': activeSection === destination.section }"
      :aria-current="activeSection === destination.section ? 'page' : undefined"
    >
      {{ destination.label }}
    </RouterLink>
  </nav>
</template>

<style scoped>
.data-platform-nav {
  display: flex;
  max-width: 100%;
  gap: 4px;
  padding: 4px;
  overflow-x: auto;
  border: 1px solid var(--rule);
  border-radius: var(--radius-lg);
  background: var(--surface-sunk);
}

.data-platform-nav__link {
  display: inline-flex;
  min-height: 36px;
  align-items: center;
  justify-content: center;
  padding: 7px 12px;
  border: 1px solid transparent;
  border-radius: var(--radius);
  color: var(--ink-soft);
  font-size: 12px;
  font-weight: 500;
  text-decoration: none;
  white-space: nowrap;
}

.data-platform-nav__link:hover {
  color: var(--ink);
  background: var(--surface-hover);
}

.data-platform-nav__link--active {
  border-color: var(--rule);
  background: var(--surface);
  color: var(--accent-strong);
  box-shadow: var(--shadow-sm);
}

@media (pointer: coarse) {
  .data-platform-nav__link { min-height: 44px; }
}

@media (max-width: 360px) {
  .data-platform-nav {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    overflow: visible;
  }
}
</style>
