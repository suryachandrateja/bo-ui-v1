<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { RouterLink, RouterView } from 'vue-router'

import Chip from '../components/ui/Chip.vue'
import Identifier from '../components/ui/Identifier.vue'
import * as api from '../lib/api'

const props = defineProps<{ node: string }>()

const identity = ref<api.NodeRow | null>(null)
const content = ref<api.ContentView | null>(null)
const error = ref('')
const loading = ref(true)
let loadRequest = 0

const TABS = [
  { name: 'object.overview', label: 'Overview' },
  { name: 'object.content', label: 'Configuration' },
  { name: 'object.relationships', label: 'Connections' },
  { name: 'object.history', label: 'Changes' },
]

const changeState = computed(() => {
  if (content.value?.draft) return { label: 'Changes in progress', tone: 'draft' as const }
  if (content.value?.pending?.governance_state === 'Scheduled') {
    return { label: 'Scheduled', tone: 'warn' as const }
  }
  if (content.value?.pending) return { label: 'Approved', tone: 'allow' as const }
  return { label: 'No open change', tone: 'neutral' as const }
})

const objectState = computed(() => ({
  label: identity.value?.lifecycle_state || 'Not set',
  tone: identity.value?.lifecycle_state ? ('published' as const) : ('neutral' as const),
}))

const displayedVersion = computed(
  () => content.value?.draft ?? content.value?.pending ?? content.value?.published,
)

const objectTypeLabel = computed(
  () => content.value?.object_type_label || identity.value?.object_type || 'Object Type',
)

const effectivePeriod = computed(() => {
  if (!identity.value?.effective_from && !identity.value?.effective_to) return 'No date restriction'
  return `${identity.value.effective_from || 'Any time'} – ${identity.value.effective_to || 'Open ended'}`
})

function kindDestination(objectKind: string) {
  return { name: 'landscape.kind', params: { kind: objectKind } }
}

async function load() {
  const request = ++loadRequest
  const node = props.node
  const isNavigation = identity.value?.name !== node
  loading.value = true
  error.value = ''
  if (isNavigation) {
    identity.value = null
    content.value = null
  }
  try {
    const [identityResult, contentResult] = await Promise.all([
      api.getNode(node),
      api.getContent(node),
    ])
    if (request !== loadRequest) return
    identity.value = identityResult
    content.value = contentResult
    if (!identity.value) error.value = 'This item is not available in your landscape.'
  } catch (caught) {
    if (request !== loadRequest) return
    error.value = caught instanceof Error ? caught.message : 'We could not load this item.'
  } finally {
    if (request === loadRequest) loading.value = false
  }
}

onMounted(load)
watch(() => props.node, load)
</script>

<template>
  <div class="object">
    <nav class="breadcrumb" aria-label="Breadcrumb">
      <RouterLink :to="{ name: 'landscape' }">Landscape</RouterLink>
      <span aria-hidden="true">/</span>
      <RouterLink
        v-if="identity"
        :to="kindDestination(identity.object_kind)"
      >
        {{ identity.object_kind }}
      </RouterLink>
      <span v-if="identity" aria-hidden="true">/</span>
      <span v-if="identity" aria-current="page">{{ identity.display_name || identity.name }}</span>
    </nav>

    <p v-if="error" class="object__error" role="alert">{{ error }}</p>
    <p v-else-if="loading" class="object__loading" role="status">Loading object workspace…</p>

    <template v-if="identity">
      <header class="object__head">
        <div class="object__summary">
          <span class="object__mark" aria-hidden="true">{{ (identity.display_name || identity.name).slice(0, 1) }}</span>
          <div class="object__title">
            <div class="object__context">
              <span>{{ identity.object_kind }}</span>
            </div>
            <h1>{{ identity.display_name || identity.name }}</h1>
            <p class="object__governing-type">
              <span>Object Type</span>
              <RouterLink
                :to="{ name: 'templates.objects.detail', params: { objectKind: identity.object_kind, objectType: identity.object_type } }"
                :aria-label="`Open Object Type ${objectTypeLabel}`"
              >
                {{ objectTypeLabel }}
              </RouterLink>
            </p>
            <p v-if="displayedVersion" class="object__version">
              Business version {{ displayedVersion.business_version }}
              <span aria-hidden="true">·</span>
              Revision {{ displayedVersion.revision_number }}
            </p>
          </div>
        </div>

        <dl class="object__summary-facts">
          <div>
            <dt>Object state</dt>
            <dd><Chip :tone="objectState.tone">{{ objectState.label }}</Chip></dd>
          </div>
          <div>
            <dt>Change status</dt>
            <dd><Chip :tone="changeState.tone">{{ changeState.label }}</Chip></dd>
          </div>
          <div>
            <dt>Effective period</dt>
            <dd>{{ effectivePeriod }}</dd>
          </div>
        </dl>
      </header>

      <nav class="tabs" aria-label="Item sections">
        <RouterLink
          v-for="tab in TABS"
          :key="tab.name"
          :to="{ name: tab.name, params: { node } }"
          class="tab"
          active-class="tab--active"
        >
          {{ tab.label }}
        </RouterLink>
      </nav>

      <RouterView :node="node" :identity="identity" @changed="load" />

      <details class="system-details">
        <summary>Schema and system details</summary>
        <dl>
          <div>
            <dt>Item ID</dt>
            <dd><Identifier :value="identity.name" /></dd>
          </div>
          <div>
            <dt>Object Type version</dt>
            <dd><Identifier :value="identity.type_revision" /></dd>
          </div>
          <div>
            <dt>Storage</dt>
            <dd><Identifier :value="identity.content_doctype" truncate /></dd>
          </div>
          <div>
            <dt>Active revision</dt>
            <dd>
              <Identifier v-if="identity.current_content_revision" :value="identity.current_content_revision" />
              <span v-else>Not available yet</span>
            </dd>
          </div>
          <div>
            <dt>Business version</dt>
            <dd>{{ displayedVersion?.business_version ?? 'Not available yet' }}</dd>
          </div>
          <div>
            <dt>Internal revision</dt>
            <dd>{{ displayedVersion?.revision_number ?? 'Not available yet' }}</dd>
          </div>
        </dl>
      </details>
    </template>
  </div>
</template>

<style scoped>
.object {
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.breadcrumb {
  display: inline-flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  width: fit-content;
  color: var(--ink-soft);
  font-size: 12px;
}

.breadcrumb a { color: var(--ink-soft); font-weight: 600; text-decoration: none; }
.breadcrumb a:hover { color: var(--accent-strong); text-decoration: underline; }
.breadcrumb > span:last-child { color: var(--ink-faint); }

.object__error,
.object__loading {
  padding: 11px 14px;
  border-radius: var(--radius);
  font-size: 12.5px;
}

.object__error {
  border: 1px solid var(--block-rule);
  background: var(--block-wash);
  color: var(--block);
}

.object__loading { color: var(--ink-soft); }

.object__head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 28px;
  padding: 24px;
  border: 1px solid var(--rule);
  border-radius: 14px;
  background: linear-gradient(135deg, var(--surface), var(--accent-wash));
}

.object__summary {
  display: flex;
  align-items: flex-start;
  gap: 16px;
  min-width: 0;
}

.object__mark {
  display: grid;
  flex: none;
  place-items: center;
  width: 48px;
  height: 48px;
  border-radius: 13px;
  background: var(--brand);
  color: #fff;
  font-size: 20px;
  font-weight: 700;
}

.object__title { min-width: 0; }
.object__title h1 {
  margin-top: 4px;
  font-size: 28px;
  letter-spacing: -0.025em;
}

.object__governing-type {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 6px;
  margin-top: 7px;
  color: var(--ink-soft);
  font-size: 12px;
}

.object__governing-type > span {
  color: var(--ink-faint);
  font-family: var(--font-mono);
  font-size: 9.5px;
  font-weight: 500;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

.object__governing-type a {
  min-width: 0;
  color: var(--accent-strong);
  font-weight: 600;
  overflow-wrap: anywhere;
  text-decoration: none;
}

.object__governing-type a:hover { text-decoration: underline; }

.object__version {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 6px;
  color: var(--ink-soft);
  font-size: 11.5px;
  font-variant-numeric: tabular-nums;
}

.object__context {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  color: var(--ink-faint);
  font-size: 10.5px;
  font-weight: 700;
  letter-spacing: 0.07em;
  text-transform: uppercase;
}

.object__summary-facts {
  display: grid;
  flex: none;
  grid-template-columns: minmax(100px, auto) minmax(180px, auto);
  gap: 13px 24px;
  margin: 0;
}

.object__summary-facts div { min-width: 0; }
.object__summary-facts dt {
  margin-bottom: 4px;
  color: var(--ink-faint);
  font-family: var(--font-mono);
  font-size: 9.5px;
  font-weight: 500;
  letter-spacing: 0.1em;
  text-transform: uppercase;
}
.object__summary-facts dd {
  margin: 0;
  color: var(--ink-soft);
  font-size: 11.5px;
  font-variant-numeric: tabular-nums;
}

.tabs {
  display: flex;
  gap: 26px;
  overflow-x: auto;
  border-bottom: 1px solid var(--rule);
}

.tab {
  position: relative;
  flex: none;
  padding: 3px 1px 12px;
  color: var(--ink-soft);
  font-size: 13px;
  font-weight: 600;
  text-decoration: none;
}

.tab::after {
  content: '';
  position: absolute;
  right: 0;
  bottom: -1px;
  left: 0;
  height: 2px;
  border-radius: 2px;
  background: transparent;
}

.tab:hover { color: var(--ink); }
.tab--active { color: var(--accent-strong); }
.tab--active::after { background: var(--accent); }

.system-details {
  margin-top: 10px;
  padding-top: 4px;
  border-top: 1px solid var(--rule);
  color: var(--ink-soft);
  font-size: 12px;
}

.system-details summary {
  width: fit-content;
  padding: 8px 0;
  cursor: pointer;
  font-weight: 600;
}

.system-details dl {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 14px;
  margin: 6px 0 0;
  padding: 16px;
  border: 1px solid var(--rule);
  border-radius: var(--radius-lg);
  background: var(--surface-sunk);
}

.system-details dt {
  margin-bottom: 6px;
  color: var(--ink-faint);
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

.system-details dd { min-width: 0; margin: 0; }

.system-fields {
  margin-top: 14px;
  padding: 16px;
  border: 1px solid var(--rule);
  border-radius: var(--radius-lg);
  background: var(--surface-sunk);
}

.system-fields h3 {
  margin-bottom: 10px;
  font-size: 12px;
}

.system-fields__list {
  display: flex;
  flex-direction: column;
}

.system-field {
  display: grid;
  grid-template-columns: minmax(180px, 1fr) 90px minmax(140px, 0.7fr);
  gap: 12px;
  align-items: center;
  padding: 8px 0;
  border-top: 1px solid var(--rule);
}

.system-field > span:first-child {
  display: flex;
  flex-wrap: wrap;
  gap: 5px 9px;
  min-width: 0;
}

.system-field strong { color: var(--ink); font-weight: 500; }
.system-field code { color: var(--ink-faint); overflow-wrap: anywhere; }
.system-field > span:not(:first-child) { color: var(--ink-faint); text-transform: capitalize; }

@media (max-width: 760px) {
  .object__head { flex-direction: column; padding: 20px; }
  .object__summary-facts { width: 100%; grid-template-columns: 1fr 1fr; }
  .system-details dl { grid-template-columns: 1fr 1fr; }
  .system-field { grid-template-columns: 1fr; gap: 2px; }
}

@media (max-width: 480px) {
  .object__summary { flex-direction: column; }
  .object__title h1 { font-size: 24px; }
  .object__summary-facts { grid-template-columns: 1fr; }
  .tabs { gap: 20px; }
  .system-details dl { grid-template-columns: 1fr; }
}

@media (pointer: coarse) {
  .tab {
    display: inline-flex;
    align-items: center;
    min-height: 44px;
    padding-block: 6px;
  }
}
</style>
