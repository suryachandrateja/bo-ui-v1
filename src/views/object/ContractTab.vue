<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'

import Chip from '../../components/ui/Chip.vue'
import Empty from '../../components/ui/Empty.vue'
import Panel from '../../components/ui/Panel.vue'
import * as api from '../../lib/api'

type FieldGroup = {
  key: string
  label: string
  instructions: string
  displayOrder: number
  repeatable: boolean
  fields: api.ContractField[]
}

const props = defineProps<{ node: string }>()

const loading = ref(true)
const error = ref('')
const view = ref<api.ContentView | null>(null)

async function load() {
  loading.value = true
  error.value = ''
  try {
    view.value = await api.getContent(props.node)
  } catch (caught) {
    error.value = caught instanceof Error ? caught.message : 'We could not load the fields for this item.'
  } finally {
    loading.value = false
  }
}

onMounted(load)
watch(() => props.node, load)

const fields = computed(() => (view.value?.contract ?? []).filter((field) => field.enabled))
const groups = computed<FieldGroup[]>(() => {
  const grouped = new Map<string, FieldGroup>()
  for (const field of fields.value) {
    const key = field.group_key || '__shared'
    const group = grouped.get(key) ?? {
      key,
      label: field.group_label || 'Shared details',
      instructions: field.group_instructions || '',
      displayOrder: field.group_display_order ?? 0,
      repeatable: field.repeatable,
      fields: [],
    }
    group.fields.push(field)
    grouped.set(key, group)
  }
  return [...grouped.values()]
    .map((group) => ({
      ...group,
      fields: [...group.fields].sort((left, right) => left.display_order - right.display_order),
    }))
    .sort((left, right) => left.displayOrder - right.displayOrder)
})

const FORMAT_LABELS: Record<string, string> = {
  Data: 'Text',
  'Small Text': 'Short text',
  'Long Text': 'Long text',
  Int: 'Whole number',
  Float: 'Number',
  Currency: 'Currency',
  Percent: 'Percentage',
  Check: 'Yes or no',
  Date: 'Date',
  Datetime: 'Date and time',
  Select: 'Choice',
  Link: 'Linked record',
  User: 'Person',
  JSON: 'Structured data',
}

function formatLabel(dataType: string) {
  return FORMAT_LABELS[dataType] || dataType
}
</script>

<template>
  <Panel
    title="Fields"
    :note="view ? `Available fields are defined by ${view.object_type_label}.` : undefined"
  >
    <template #actions>
      <span v-if="fields.length" class="field-total">{{ fields.length }} fields</span>
    </template>

    <p v-if="error" class="tab-message tab-message--error" role="alert">{{ error }}</p>
    <p v-else-if="loading" class="tab-message" role="status">Loading fields…</p>

    <Empty
      v-else-if="!fields.length"
      title="No fields yet"
      hint="Fields will appear here when they are added to this item's template."
    />

    <div v-else class="field-groups">
      <section v-for="group in groups" :key="group.key" class="field-group">
        <header class="field-group__head">
          <div>
            <div class="field-group__title">
              <h3>{{ group.label }}</h3>
              <Chip v-if="group.repeatable" tone="neutral">Multiple items</Chip>
            </div>
            <p v-if="group.instructions">{{ group.instructions }}</p>
          </div>
          <span>{{ group.fields.length }} {{ group.fields.length === 1 ? 'field' : 'fields' }}</span>
        </header>

        <div class="field-list">
          <article v-for="field in group.fields" :key="field.field_key" class="field-row">
            <div class="field-row__main">
              <h4>{{ field.label }}</h4>
              <p v-if="field.instructions">{{ field.instructions }}</p>
              <p v-else class="field-row__empty">No additional instructions</p>
            </div>
            <dl class="field-row__facts">
              <div>
                <dt>Format</dt>
                <dd>{{ formatLabel(field.data_type) }}</dd>
              </div>
              <div>
                <dt>Use</dt>
                <dd>{{ field.required ? 'Required' : 'Optional' }}</dd>
              </div>
            </dl>
          </article>
        </div>
      </section>
    </div>
  </Panel>
</template>

<style scoped>
.tab-message {
  color: var(--ink-soft);
  font-size: 12.5px;
}

.tab-message--error {
  padding: 10px 12px;
  border: 1px solid var(--block-rule);
  border-radius: var(--radius);
  background: var(--block-wash);
  color: var(--block);
}

.field-total {
  color: var(--ink-faint);
  font-size: 11.5px;
  white-space: nowrap;
}

.field-groups {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.field-group {
  overflow: hidden;
  border: 1px solid var(--rule);
  border-radius: var(--radius-lg);
}

.field-group__head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 20px;
  padding: 14px 16px;
  border-bottom: 1px solid var(--rule);
  background: var(--surface-sunk);
}

.field-group__title {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.field-group__head h3 { font-size: 13.5px; }
.field-group__head p {
  max-width: 68ch;
  margin-top: 3px;
  color: var(--ink-soft);
  font-size: 11.5px;
}

.field-group__head > span {
  flex: none;
  color: var(--ink-faint);
  font-size: 10.5px;
}

.field-list { display: flex; flex-direction: column; }

.field-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(210px, 0.45fr);
  gap: 24px;
  padding: 14px 16px;
  border-bottom: 1px solid var(--rule);
}

.field-row:last-child { border-bottom: 0; }
.field-row__main { min-width: 0; }
.field-row__main h4 { font-size: 12.5px; }
.field-row__main p {
  margin-top: 3px;
  color: var(--ink-soft);
  font-size: 11.5px;
}

.field-row__main .field-row__empty { color: var(--ink-faint); }

.field-row__facts {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;
  margin: 0;
}

.field-row__facts dt {
  color: var(--ink-faint);
  font-size: 9.5px;
  font-weight: 600;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

.field-row__facts dd {
  margin: 2px 0 0;
  color: var(--ink-soft);
  font-size: 11.5px;
}

@media (max-width: 640px) {
  .field-group__head,
  .field-row { grid-template-columns: 1fr; }
  .field-group__head { display: grid; gap: 7px; }
  .field-row { gap: 12px; }
}
</style>
