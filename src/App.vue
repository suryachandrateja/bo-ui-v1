<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { RouterLink, RouterView, useRoute } from 'vue-router'

import NewItemDialog from './components/NewItemDialog.vue'
import Btn from './components/ui/Btn.vue'
import { useSession } from './stores/session'
import SignIn from './views/SignIn.vue'

const session = useSession()
const route = useRoute()
const creator = ref<InstanceType<typeof NewItemDialog> | null>(null)
const theme = ref<'system' | 'light' | 'dark'>('system')
const inTemplates = computed(() => String(route.name ?? '').startsWith('templates'))
const inLibrary = computed(() => {
  const name = String(route.name ?? '')
  return name.startsWith('library') || name.startsWith('object')
})
const canCreateBusinessObject = computed(() => {
  const name = String(route.name ?? '')
  return name === 'library.objects' || name.startsWith('object')
})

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
</script>

<template>
  <div v-if="session.status === 'checking'" class="boot" role="status">
    <span class="boot__pulse" aria-hidden="true" />
    <p>Opening Ledger…</p>
  </div>

  <SignIn v-else-if="session.status === 'guest'" />

  <div v-else class="shell">
    <a class="skip" href="#main-content">Skip to content</a>

    <header class="topbar">
      <RouterLink :to="{ name: 'library' }" class="topbar__brand" aria-label="Ledger home">
        <span class="topbar__mark" aria-hidden="true">
          <svg viewBox="0 0 24 24">
            <path d="M5 17.5V9.8c0-.8.5-1.5 1.2-1.8l10-3.8c1.3-.5 2.8.5 2.8 1.9v7.4c0 .8-.5 1.5-1.2 1.8l-10 4c-1.3.5-2.8-.5-2.8-1.8Z" />
            <path d="m8.7 9.1 6.7 5.9M15.4 6.3l-6.7 10" />
          </svg>
        </span>
        <strong>Ledger</strong>
      </RouterLink>

      <nav class="topbar__nav" aria-label="Primary">
        <RouterLink
          :to="{ name: 'library' }"
          class="topbar__nav-link"
          :class="{ 'topbar__nav-link--active': inLibrary }"
          :aria-current="inLibrary ? 'page' : undefined"
        >
          Library
        </RouterLink>
        <RouterLink
          :to="{ name: 'templates' }"
          class="topbar__nav-link"
          :class="{ 'topbar__nav-link--active': inTemplates }"
          :aria-current="inTemplates ? 'page' : undefined"
        >
          Templates
        </RouterLink>
      </nav>

      <div class="topbar__right">
        <Btn v-if="canCreateBusinessObject" size="sm" variant="primary" @click="creator?.open()">
          <svg class="button-icon" viewBox="0 0 20 20" aria-hidden="true">
            <path d="M10 4v12M4 10h12" />
          </svg>
          New item
        </Btn>

        <Btn
          class="theme-button"
          size="sm"
          variant="ghost"
          :title="`Theme: ${theme}. Activate to change.`"
          @click="cycleTheme"
        >
          {{ theme === 'dark' ? 'Dark' : theme === 'light' ? 'Light' : 'System' }}
        </Btn>
        <span class="topbar__user">{{ session.user }}</span>
        <Btn size="sm" variant="ghost" @click="session.signOut()">Sign out</Btn>
      </div>
    </header>

    <main id="main-content" class="content" tabindex="-1">
      <RouterView />
    </main>

    <NewItemDialog ref="creator" />
  </div>
</template>

<style scoped>
.boot {
  min-height: 100vh;
  display: grid;
  place-items: center;
  align-content: center;
  gap: 14px;
  color: var(--ink-soft);
  font-size: 13px;
}

.boot__pulse {
  width: 24px;
  height: 24px;
  border-radius: 50%;
  border: 2px solid var(--rule-strong);
  border-top-color: var(--accent);
  animation: spin 700ms linear infinite;
}

@keyframes spin {
  to { transform: rotate(360deg); }
}

.shell {
  min-height: 100vh;
  display: flex;
  flex-direction: column;
}

.skip {
  position: fixed;
  z-index: 100;
  top: 8px;
  left: 12px;
  padding: 8px 12px;
  border-radius: var(--radius);
  background: var(--ink);
  color: var(--ground);
  transform: translateY(-140%);
}

.skip:focus { transform: translateY(0); }

.topbar {
  position: sticky;
  top: 0;
  z-index: 20;
  display: flex;
  align-items: center;
  gap: 20px;
  min-height: 62px;
  padding: 9px 28px;
  background: color-mix(in srgb, var(--surface) 92%, transparent);
  backdrop-filter: blur(14px);
  border-bottom: 1px solid var(--rule);
}

.topbar__brand {
  display: flex;
  align-items: center;
  gap: 10px;
  flex: none;
  color: var(--ink);
  text-decoration: none;
}

.topbar__brand strong {
  font-size: 13.5px;
  letter-spacing: -0.01em;
}

.topbar__mark {
  display: grid;
  place-items: center;
  width: 34px;
  height: 34px;
  border-radius: 10px;
  background: var(--brand);
  color: #fff;
}

.topbar__mark svg {
  width: 21px;
  fill: none;
  stroke: currentColor;
  stroke-linecap: round;
  stroke-linejoin: round;
  stroke-width: 1.5;
}

.topbar__right {
  display: flex;
  align-items: center;
  gap: 5px;
  margin-inline-start: auto;
}

.topbar__nav {
  display: flex;
  align-items: center;
  gap: 4px;
}

.topbar__nav-link {
  display: inline-flex;
  align-items: center;
  min-height: 36px;
  padding: 6px 11px;
  border: 1px solid transparent;
  border-radius: var(--radius);
  color: var(--ink-soft);
  font-size: 12.5px;
  font-weight: 500;
  text-decoration: none;
  transition:
    background var(--duration) var(--ease),
    border-color var(--duration) var(--ease),
    color var(--duration) var(--ease);
}

.topbar__nav-link:hover {
  background: var(--surface-hover);
  color: var(--ink);
}

.topbar__nav-link--active {
  border-color: var(--accent-soft);
  background: var(--accent-wash);
  color: var(--accent-strong);
}

.button-icon {
  width: 15px;
  fill: none;
  stroke: currentColor;
  stroke-linecap: round;
  stroke-width: 1.8;
}

.topbar__user {
  max-width: 18ch;
  overflow: hidden;
  color: var(--ink-faint);
  font-size: 11.5px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.content {
  flex: 1;
  width: 100%;
  max-width: 1280px;
  margin: 0 auto;
  padding: 34px 30px 84px;
}

@media (max-width: 720px) {
  .topbar {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    gap: 8px;
    padding: 9px 12px 0;
  }

  .topbar__nav {
    grid-column: 1 / -1;
    grid-row: 2;
    padding: 0 0 8px;
  }

  .topbar__nav-link {
    justify-content: center;
    flex: 1;
  }

  .topbar__right {
    grid-column: 2;
    grid-row: 1;
    justify-self: end;
  }

  .topbar__user,
  .theme-button { display: none; }

  .content { padding: 26px 16px 64px; }
}
</style>
