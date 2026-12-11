<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { RouterLink, RouterView, useRoute } from 'vue-router'

import NewItemDialog from './components/NewItemDialog.vue'
import AudienceLensSwitcher from './components/shell/AudienceLensSwitcher.vue'
import Btn from './components/ui/Btn.vue'
import { useAudienceLens } from './stores/audienceLens'
import { useSession } from './stores/session'
import SignIn from './views/SignIn.vue'

const session = useSession()
const audienceLens = useAudienceLens()
const route = useRoute()
const creator = ref<InstanceType<typeof NewItemDialog> | null>(null)
const mainContent = ref<HTMLElement | null>(null)
const theme = ref<'system' | 'light' | 'dark'>('system')
const inLandscape = computed(() => {
  const name = String(route.name ?? '')
  return (
    name.startsWith('landscape') ||
    name.startsWith('object') ||
    name === 'library' ||
    name === 'library.objects' ||
    name === 'library.connections'
  )
})
const inDataPlatform = computed(() => String(route.name ?? '').startsWith('data-platform'))
const inDesign = computed(() => String(route.name ?? '').startsWith('templates'))
const inAdministration = computed(() => {
  const name = String(route.name ?? '')
  return name.startsWith('library.identities') || name.startsWith('administration.')
})
const showLensSwitcher = computed(() => {
  const name = String(route.name ?? '')
  return (
    name === 'landscape' ||
    name === 'landscape.objects' ||
    name === 'landscape.kind' ||
    name === 'library' ||
    name === 'library.objects'
  )
})
const canAuthorAnyKind = computed(() => {
  const capabilities = session.capabilities
  if (!capabilities) return false
  if (capabilities.deployment.author) return true
  return (
    Object.values(capabilities.by_kind).some((kind) => kind.author) ||
    Object.values(capabilities.by_type ?? {}).some((type) => type.author)
  )
})
const creationContext = computed(() => ({
  objectKind: '',
  objectType: '',
  title: 'New business object',
  buttonLabel: 'New item',
}))
const canCreateBusinessObject = computed(() => {
  const name = String(route.name ?? '')
  const objectCreationSurface =
    name === 'landscape' ||
    name === 'landscape.objects' ||
    name === 'landscape.kind' ||
    name.startsWith('object')
  return objectCreationSurface && canAuthorAnyKind.value
})

function openCreator() {
  creator.value?.open({
    objectKind: creationContext.value.objectKind || undefined,
    objectType: creationContext.value.objectType || undefined,
    title: creationContext.value.title,
  })
}

function focusMainContent() {
  const main = mainContent.value
  if (!main) return
  main.focus({ preventScroll: true })
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  main.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' })
}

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

async function signOut() {
  audienceLens.reset()
  await session.signOut()
}
</script>

<template>
  <div v-if="session.status === 'checking'" class="boot" role="status">
    <span class="boot__pulse" aria-hidden="true" />
    <p>Opening Ledger…</p>
  </div>

  <SignIn v-else-if="session.status === 'guest'" />

  <div v-else class="shell">
    <a
      class="skip"
      href="#main-content"
      @click.prevent="focusMainContent"
      @keydown.enter.prevent="focusMainContent"
    >
      Skip to content
    </a>

    <header
      class="topbar"
      :class="{ 'topbar--action-rich': showLensSwitcher || canCreateBusinessObject }"
    >
      <RouterLink :to="{ name: 'landscape' }" class="topbar__brand" aria-label="Ledger home">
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
          :to="{ name: 'landscape' }"
          class="topbar__nav-link"
          :class="{ 'topbar__nav-link--active': inLandscape }"
          :aria-current="inLandscape ? 'page' : undefined"
        >
          Landscape
        </RouterLink>
        <RouterLink
          :to="{ name: 'data-platform' }"
          class="topbar__nav-link"
          :class="{ 'topbar__nav-link--active': inDataPlatform }"
          :aria-current="inDataPlatform ? 'page' : undefined"
        >
          Data Platform
        </RouterLink>
        <RouterLink
          :to="{ name: 'templates' }"
          class="topbar__nav-link"
          :class="{ 'topbar__nav-link--active': inDesign }"
          :aria-current="inDesign ? 'page' : undefined"
        >
          Design
        </RouterLink>
        <RouterLink
          :to="{ name: 'library.identities' }"
          class="topbar__nav-link"
          :class="{ 'topbar__nav-link--active': inAdministration }"
          :aria-current="inAdministration ? 'page' : undefined"
        >
          Administration
        </RouterLink>
      </nav>

      <div class="topbar__right">
        <div v-if="showLensSwitcher" class="topbar__lens">
          <AudienceLensSwitcher />
        </div>

        <Btn
          v-if="canCreateBusinessObject"
          class="topbar__create"
          size="sm"
          variant="primary"
          :aria-label="`Create ${creationContext.buttonLabel.toLowerCase()}`"
          @click="openCreator"
        >
          <svg class="button-icon" viewBox="0 0 20 20" aria-hidden="true">
            <path d="M10 4v12M4 10h12" />
          </svg>
          <span class="topbar__create-label">{{ creationContext.buttonLabel }}</span>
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
        <Btn size="sm" variant="ghost" @click="signOut">Sign out</Btn>
      </div>
    </header>

    <main id="main-content" ref="mainContent" class="content" tabindex="-1">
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
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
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
  min-width: 0;
  align-items: center;
  gap: 5px;
  justify-self: end;
}

.topbar__lens {
  min-width: 0;
  margin-inline-end: 5px;
}

.topbar__nav {
  display: flex;
  min-width: 0;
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

@media (max-width: 1050px) {
  .topbar {
    grid-template-columns: minmax(0, 1fr) auto;
    gap: 8px;
    padding: 9px 16px 10px;
  }

  .topbar__nav {
    grid-column: 1 / -1;
    grid-row: 2;
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    padding: 0;
  }

  .topbar__nav-link {
    justify-content: center;
    min-height: 40px;
    text-align: center;
  }

  .topbar__right {
    grid-column: 2;
    grid-row: 1;
    justify-self: end;
  }

  .topbar__user,
  .theme-button { display: none; }

  .content { padding: 30px 22px 72px; }
}

@media (max-width: 700px) {
  .topbar--action-rich .topbar__right {
    grid-column: 1 / -1;
    grid-row: 3;
    width: 100%;
    justify-self: stretch;
  }

  .topbar__lens {
    min-width: 150px;
    flex: 1;
    margin-inline-end: 3px;
  }
}

@media (max-width: 560px) {
  .topbar { padding-inline: 12px; }

  .topbar__nav { gap: 2px; }

  .topbar__nav-link {
    min-height: 44px;
    padding: 5px 3px;
    font-size: 11px;
    line-height: 1.15;
  }

  .topbar__create { min-width: 36px; padding-inline: 9px; }
  .topbar__create-label { display: none; }

  .content { padding: 26px 16px 64px; }
}

@media (pointer: coarse) {
  .topbar__nav-link { min-height: 44px; }
}
</style>
