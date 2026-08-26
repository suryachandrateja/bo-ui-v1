<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { RouterLink, RouterView, useRoute } from 'vue-router'

import Btn from './components/ui/Btn.vue'
import SignIn from './views/SignIn.vue'
import { useSession } from './stores/session'

const session = useSession()
const route = useRoute()

/**
 * Navigation names user destinations, not backend object types. Kinds are
 * deployment-local data and appear as facets inside Catalog.
 */
const DESTINATIONS = [
  { name: 'work', label: 'Work', hint: 'What needs attention' },
  { name: 'catalog', label: 'Catalog', hint: 'Every named object' },
  { name: 'model', label: 'Model', hint: 'Types, relationships, lifecycles' },
]

const theme = ref<'system' | 'light' | 'dark'>('system')

onMounted(() => {
  try {
    const stored = localStorage.getItem('cp-theme')
    if (stored === 'light' || stored === 'dark') applyTheme(stored)
  } catch {
    /* Private windows and blocked site data are fine; system theme applies. */
  }
  session.bootstrap()
})

function applyTheme(next: 'system' | 'light' | 'dark') {
  theme.value = next
  const root = document.documentElement
  if (next === 'system') root.removeAttribute('data-theme')
  else root.setAttribute('data-theme', next)
  try {
    if (next === 'system') localStorage.removeItem('cp-theme')
    else localStorage.setItem('cp-theme', next)
  } catch {
    /* Non-fatal: the choice simply does not persist. */
  }
}

function cycleTheme() {
  applyTheme(theme.value === 'system' ? 'dark' : theme.value === 'dark' ? 'light' : 'system')
}

const activeRoot = computed(() => {
  if (route.name === 'work') return 'work'
  if (String(route.name ?? '').startsWith('object') || route.name === 'catalog') return 'catalog'
  return 'model'
})
</script>

<template>
  <div v-if="session.status === 'checking'" class="boot">
    <span class="boot__pulse" aria-hidden="true" />
    <p>Opening the control plane…</p>
  </div>

  <SignIn v-else-if="session.status === 'guest'" />

  <div v-else class="shell">
    <header class="topbar">
      <div class="topbar__brand">
        <span class="topbar__mark" aria-hidden="true">◈</span>
        <div>
          <strong>Control Plane</strong>
          <span class="eyebrow">Semantic management</span>
        </div>
      </div>

      <nav class="topbar__nav" aria-label="Primary">
        <RouterLink
          v-for="destination in DESTINATIONS"
          :key="destination.name"
          :to="{ name: destination.name }"
          class="navlink"
          :class="{ 'navlink--active': activeRoot === destination.name }"
          :title="destination.hint"
        >
          {{ destination.label }}
        </RouterLink>
      </nav>

      <div class="topbar__right">
        <span class="topbar__user mono">{{ session.user }}</span>
        <Btn size="sm" variant="ghost" :title="`Theme: ${theme}`" @click="cycleTheme">
          {{ theme === 'dark' ? 'Dark' : theme === 'light' ? 'Light' : 'System' }}
        </Btn>
        <Btn size="sm" variant="ghost" @click="session.signOut()">Sign out</Btn>
      </div>
    </header>

    <main class="content">
      <RouterView />
    </main>
  </div>
</template>

<style scoped>
.boot {
  min-height: 100vh;
  display: grid;
  place-items: center;
  gap: 14px;
  color: var(--ink-soft);
  font-size: 13px;
}

.boot__pulse {
  width: 24px;
  height: 24px;
  border-radius: 50%;
  border: 2px solid var(--rule-strong);
  border-top-color: var(--layer-type);
  animation: spin 700ms linear infinite;
}

@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}

.shell {
  min-height: 100vh;
  display: flex;
  flex-direction: column;
}

.topbar {
  position: sticky;
  top: 0;
  z-index: 20;
  display: flex;
  align-items: center;
  gap: 24px;
  padding: 10px 24px;
  background: color-mix(in srgb, var(--surface) 88%, transparent);
  backdrop-filter: blur(10px);
  border-bottom: 1px solid var(--rule);
}

.topbar__brand {
  display: flex;
  align-items: center;
  gap: 10px;
  flex: none;
}

.topbar__brand strong {
  display: block;
  font-size: 13.5px;
  letter-spacing: -0.01em;
}

.topbar__mark {
  display: grid;
  place-items: center;
  width: 28px;
  height: 28px;
  border-radius: var(--radius);
  background: var(--layer-kind);
  color: var(--surface);
  font-size: 13px;
}

.topbar__nav {
  display: flex;
  gap: 2px;
  margin-inline-start: 8px;
}

.navlink {
  padding: 6px 12px;
  border-radius: var(--radius);
  font-size: 13px;
  font-weight: 500;
  color: var(--ink-soft);
  text-decoration: none;
  transition: background var(--duration) var(--ease), color var(--duration) var(--ease);
}

.navlink:hover {
  background: var(--surface-hover);
  color: var(--ink);
}

.navlink--active {
  background: var(--layer-type-wash);
  color: var(--layer-kind);
}

.topbar__right {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-inline-start: auto;
}

.topbar__user {
  font-size: 11.5px;
  color: var(--ink-faint);
  max-width: 22ch;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.content {
  flex: 1;
  width: 100%;
  max-width: 1240px;
  margin: 0 auto;
  padding: 28px 24px 80px;
}

@media (max-width: 720px) {
  .topbar {
    flex-wrap: wrap;
    gap: 10px;
  }

  .topbar__right {
    width: 100%;
    margin-inline-start: 0;
  }
}
</style>
