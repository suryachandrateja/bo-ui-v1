<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { RouterLink, RouterView } from 'vue-router'

import Chip from '../components/ui/Chip.vue'
import Identifier from '../components/ui/Identifier.vue'
import * as api from '../lib/api'

const props = defineProps<{ node: string }>()

const identity = ref<api.NodeRow | null>(null)
const systemFields = ref<api.ContractField[]>([])
const content = ref<api.ContentView | null>(null)
const error = ref('')

const TABS = [
  { name: 'object.content', label: 'Details' },
  { name: 'object.relationships', label: 'Connections' },
  { name: 'object.contract', label: 'Fields' },
  { name: 'object.history', label: 'Activity' },
]

const state = computed(() => {
  if (content.value?.draft) return { label: 'Changes in progress', tone: 'draft' as const }
  if (content.value?.pending?.governance_state === 'Scheduled') {
    return { label: 'Scheduled', tone: 'warn' as const }
  }
  if (content.value?.pending) return { label: 'Approved', tone: 'allow' as const }
  if (!identity.value?.current_content_revision) return { label: 'Ready to complete', tone: 'neutral' as const }
  return { label: identity.value.lifecycle_state || 'Current', tone: 'published' as const }
})

const displayedVersion = computed(
  () => content.value?.draft ?? content.value?.pending ?? content.value?.published,
)

async function load() {
  error.value = ''
  content.value = null
  try {
    const [rows, contentResult] = await Promise.all([api.listNodes(), api.getContent(props.node)])
    identity.value = rows.find((row) => row.name === props.node) ?? null
    systemFields.value = contentResult.contract
    content.value = contentResult
    if (!identity.value) error.value = 'This item is not available in your library.'
  } catch (caught) {
    error.value = caught instanceof Error ? caught.message : 'We could not load this item.'
  }
}

onMounted(load)
watch(() => props.node, load)
</script>

<template>
  <div class="object">
    <RouterLink :to="{ name: 'library.objects' }" class="object__back">
      <svg viewBox="0 0 20 20" aria-hidden="true"><path d="m12 4-6 6 6 6" /></svg>
      Back to library
    </RouterLink>

    <p v-if="error" class="object__error" role="alert">{{ error }}</p>

    <template v-if="identity">
      <header class="object__head">
        <div class="object__summary">
          <span class="object__mark" aria-hidden="true">{{ (identity.display_name || identity.name).slice(0, 1) }}</span>
          <div class="object__title">
            <div class="object__context">
              <span>{{ identity.object_kind }}</span>
              <span aria-hidden="true">/</span>
              <span>{{ identity.object_type }}</span>
            </div>
            <h1>{{ identity.display_name || identity.name }}</h1>
            <p v-if="displayedVersion" class="object__version">
              Business version {{ displayedVersion.business_version }}
              <span aria-hidden="true">·</span>
              Revision {{ displayedVersion.revision_number }}
            </p>
          </div>
        </div>

        <div class="object__status">
          <span class="eyebrow">Status</span>
          <Chip :tone="state.tone">{{ state.label }}</Chip>
        </div>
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
        <summary>System details</summary>
        <dl>
          <div>
            <dt>Item ID</dt>
            <dd><Identifier :value="identity.name" /></dd>
          </div>
          <div>
            <dt>Template version</dt>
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

        <section v-if="systemFields.length" class="system-fields" aria-labelledby="system-fields-title">
          <h3 id="system-fields-title">Field sources</h3>
          <div class="system-fields__list">
            <div v-for="field in systemFields" :key="field.field_key" class="system-field">
              <span>
                <strong>{{ field.label }}</strong>
                <code>{{ field.field_key }}</code>
              </span>
              <span>{{ field.source_layer }}</span>
              <span>{{ field.overridden_by.length ? `Customized by ${field.overridden_by.join(', ')}` : 'Unchanged' }}</span>
            </div>
          </div>
        </section>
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

.object__back {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  width: fit-content;
  color: var(--ink-soft);
  font-size: 12px;
  font-weight: 600;
  text-decoration: none;
}

.object__back:hover { color: var(--accent-strong); }
.object__back svg {
  width: 15px;
  fill: none;
  stroke: currentColor;
  stroke-linecap: round;
  stroke-linejoin: round;
  stroke-width: 1.7;
}

.object__error {
  padding: 11px 14px;
  border: 1px solid var(--block-rule);
  border-radius: var(--radius);
  background: var(--block-wash);
  color: var(--block);
  font-size: 12.5px;
}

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

.object__status {
  display: flex;
  flex: none;
  align-items: flex-end;
  flex-direction: column;
  gap: 6px;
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
  .object__status { align-items: flex-start; }
  .system-details dl { grid-template-columns: 1fr 1fr; }
  .system-field { grid-template-columns: 1fr; gap: 2px; }
}

@media (max-width: 480px) {
  .object__summary { flex-direction: column; }
  .object__title h1 { font-size: 24px; }
  .system-details dl { grid-template-columns: 1fr; }
}
</style>
