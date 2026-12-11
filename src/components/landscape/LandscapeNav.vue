<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import { useRoute } from 'vue-router'

const route = useRoute()
const routeName = computed(() => String(route.name ?? ''))
const businessObjectsActive = computed(() =>
  ['landscape.objects', 'landscape.kind'].includes(routeName.value),
)
const changeSetsActive = computed(() => routeName.value.startsWith('landscape.change-sets'))
</script>

<template>
  <nav class="landscape-nav" aria-label="Landscape sections">
    <RouterLink :to="{ name: 'landscape' }">Explore</RouterLink>
    <RouterLink
      :to="{ name: 'landscape.objects' }"
      :class="{ 'landscape-nav__link--active': businessObjectsActive }"
      :aria-current="businessObjectsActive ? 'page' : undefined"
    >
      Business objects
    </RouterLink>
    <RouterLink
      :to="{ name: 'landscape.change-sets' }"
      :class="{ 'landscape-nav__link--active': changeSetsActive }"
      :aria-current="changeSetsActive ? 'page' : undefined"
    >
      Change sets
    </RouterLink>
  </nav>
</template>

<style scoped>
.landscape-nav {
  display: flex;
  width: fit-content;
  max-width: 100%;
  padding: 3px;
  overflow-x: auto;
  border: 1px solid var(--rule);
  border-radius: var(--radius-lg);
  background: var(--surface-sunk);
}

.landscape-nav a {
  display: inline-flex;
  min-height: 36px;
  flex: none;
  align-items: center;
  padding: 6px 12px;
  border: 1px solid transparent;
  border-radius: var(--radius);
  color: var(--ink-soft);
  font-size: 12px;
  font-weight: 600;
  text-decoration: none;
}

.landscape-nav a:hover { color: var(--ink); }
.landscape-nav a.router-link-exact-active,
.landscape-nav a.landscape-nav__link--active {
  border-color: var(--rule);
  background: var(--surface);
  color: var(--accent-strong);
  box-shadow: var(--shadow-sm);
}

@media (pointer: coarse) {
  .landscape-nav a { min-height: 44px; }
}

@media (max-width: 560px) {
  .landscape-nav {
    display: grid;
    width: 100%;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    overflow: visible;
  }

  .landscape-nav a {
    min-width: 0;
    justify-content: center;
    padding-inline: 6px;
    font-size: 10.5px;
    line-height: 1.2;
    text-align: center;
  }
}
</style>
