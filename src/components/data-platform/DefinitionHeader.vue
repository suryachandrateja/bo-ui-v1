<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink } from 'vue-router'

import type { DefinitionState } from '../../lib/dataPlatformApi'
import Chip from '../ui/Chip.vue'
import Identifier from '../ui/Identifier.vue'

const props = defineProps<{
  section: string
  headingId: string
  label: string
  code: string
  version: number
  state: DefinitionState
  description?: string | null
  grain?: string | null
  checksum?: string | null
  fabricated?: boolean | 0 | 1
}>()

const stateTone = computed(() => {
  if (props.state === 'Published') return 'published' as const
  if (props.state === 'Retired') return 'neutral' as const
  return 'draft' as const
})
</script>

<template>
  <header class="definition-head">
    <nav class="definition-head__breadcrumb" aria-label="Breadcrumb">
      <RouterLink :to="{ name: 'data-platform' }">Data Platform</RouterLink>
      <span aria-hidden="true">/</span>
      <span>{{ section }}</span>
      <span aria-hidden="true">/</span>
      <span aria-current="page">{{ label }}</span>
    </nav>

    <div class="definition-head__body">
      <div class="definition-head__title">
        <p class="eyebrow">{{ section }} definition</p>
        <h1 :id="headingId">{{ label }}</h1>
        <p v-if="description" class="definition-head__description">{{ description }}</p>
        <div class="definition-head__identity">
          <Identifier :value="code" :label="`${section} code`" />
          <Chip :tone="stateTone">{{ state }}</Chip>
          <Chip mono>v{{ version }}</Chip>
          <Chip v-if="fabricated" tone="warn">Fabricated demo</Chip>
        </div>
      </div>

      <dl class="definition-head__facts">
        <div>
          <dt>Definition version</dt>
          <dd class="mono">{{ code }}@{{ version }}</dd>
        </div>
        <div v-if="grain">
          <dt>Grain</dt>
          <dd>{{ grain }}</dd>
        </div>
        <div v-if="checksum">
          <dt>Checksum</dt>
          <dd><Identifier :value="checksum" label="checksum" truncate /></dd>
        </div>
      </dl>
    </div>
  </header>
</template>

<style scoped>
.definition-head {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.definition-head__breadcrumb {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  color: var(--ink-faint);
  font-size: 11.5px;
}

.definition-head__breadcrumb a {
  color: var(--ink-soft);
  font-weight: 600;
  text-decoration: none;
}

.definition-head__breadcrumb a:hover { color: var(--accent-strong); text-decoration: underline; }

.definition-head__body {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(240px, 0.42fr);
  gap: 28px;
  padding: 24px;
  border: 1px solid var(--rule);
  border-radius: 14px;
  background: linear-gradient(135deg, var(--surface), var(--accent-wash));
}

.definition-head__title { min-width: 0; }
.definition-head h1 { margin-top: 4px; font-size: clamp(24px, 4vw, 31px); }

.definition-head__description {
  max-width: 68ch;
  margin-top: 8px;
  color: var(--ink-soft);
  font-size: 13px;
}

.definition-head__identity {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 7px;
  margin-top: 14px;
}

.definition-head__facts {
  display: grid;
  align-content: start;
  gap: 12px;
  margin: 0;
}

.definition-head__facts div {
  min-width: 0;
  padding-bottom: 10px;
  border-bottom: 1px solid var(--rule);
}

.definition-head__facts div:last-child { padding-bottom: 0; border: 0; }
.definition-head__facts dt { color: var(--ink-faint); font-size: 10px; letter-spacing: 0.08em; text-transform: uppercase; }
.definition-head__facts dd { min-width: 0; margin: 4px 0 0; color: var(--ink); font-size: 12px; overflow-wrap: anywhere; }

@media (max-width: 700px) {
  .definition-head__body { grid-template-columns: 1fr; gap: 20px; padding: 20px; }
}
</style>
