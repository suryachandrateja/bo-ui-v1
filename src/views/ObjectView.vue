<script setup lang="ts">
import { onMounted, ref, watch } from 'vue'
import { RouterLink, RouterView } from 'vue-router'

import Chip from '../components/ui/Chip.vue'
import Identifier from '../components/ui/Identifier.vue'
import * as api from '../lib/api'

const props = defineProps<{ node: string }>()

const identity = ref<api.NodeRow | null>(null)
const error = ref('')

const TABS = [
  { name: 'object.contract', label: 'Contract' },
  { name: 'object.content', label: 'Content' },
  { name: 'object.relationships', label: 'Relationships' },
  { name: 'object.history', label: 'History' },
]

async function load() {
  error.value = ''
  try {
    const rows = await api.listNodes()
    identity.value = rows.find((row) => row.name === props.node) ?? null
    if (!identity.value) error.value = `Named object ${props.node} is not visible to you.`
  } catch (caught) {
    error.value = caught instanceof Error ? caught.message : 'Could not load this object.'
  }
}

onMounted(load)
watch(() => props.node, load)
</script>

<template>
  <div class="object">
    <RouterLink :to="{ name: 'catalog' }" class="object__back">← Catalog</RouterLink>

    <p v-if="error" class="object__error" role="alert">{{ error }}</p>

    <template v-if="identity">
      <header class="object__head">
        <div class="object__title">
          <h1>{{ identity.display_name || identity.name }}</h1>
          <div class="object__meta">
            <Chip tone="kind">{{ identity.object_kind }}</Chip>
            <span class="object__sep" aria-hidden="true">›</span>
            <span class="mono object__type">{{ identity.object_type }}</span>
            <span class="object__sep" aria-hidden="true">›</span>
            <Identifier :value="identity.type_revision" label="Pinned type revision" />
          </div>
        </div>

        <dl class="object__facts">
          <div>
            <dt class="eyebrow">Identity</dt>
            <dd><Identifier :value="identity.name" /></dd>
          </div>
          <div>
            <dt class="eyebrow">Content table</dt>
            <dd><Identifier :value="identity.content_doctype" truncate /></dd>
          </div>
          <div>
            <dt class="eyebrow">Current content</dt>
            <dd>
              <Identifier v-if="identity.current_content_revision" :value="identity.current_content_revision" />
              <Chip v-else tone="neutral">Never published</Chip>
            </dd>
          </div>
        </dl>
      </header>

      <nav class="tabs" aria-label="Object sections">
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
    </template>
  </div>
</template>

<style scoped>
.object {
  display: flex;
  flex-direction: column;
  gap: 18px;
}

.object__back {
  font-size: 12px;
  color: var(--ink-soft);
  text-decoration: none;
  width: fit-content;
}

.object__back:hover {
  color: var(--ink);
}

.object__error {
  padding: 10px 13px;
  border-radius: var(--radius);
  background: var(--block-wash);
  border: 1px solid var(--block-rule);
  color: var(--block);
  font-size: 12.5px;
}

.object__head {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  justify-content: space-between;
  gap: 20px;
}

.object__title h1 {
  font-size: 24px;
  letter-spacing: -0.02em;
}

.object__meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 7px;
  margin-top: 8px;
}

.object__sep {
  color: var(--ink-faint);
  font-size: 12px;
}

.object__type {
  font-size: 12px;
  color: var(--ink-soft);
}

.object__facts {
  display: flex;
  gap: 22px;
  margin: 0;
  flex-wrap: wrap;
}

.object__facts dt {
  margin-bottom: 4px;
}

.object__facts dd {
  margin: 0;
}

.tabs {
  display: flex;
  gap: 2px;
  border-bottom: 1px solid var(--rule);
}

.tab {
  padding: 8px 13px;
  font-size: 13px;
  font-weight: 500;
  color: var(--ink-soft);
  text-decoration: none;
  border-bottom: 2px solid transparent;
  margin-bottom: -1px;
  transition: color var(--duration) var(--ease), border-color var(--duration) var(--ease);
}

.tab:hover {
  color: var(--ink);
}

.tab--active {
  color: var(--layer-kind);
  border-bottom-color: var(--layer-type);
}
</style>
