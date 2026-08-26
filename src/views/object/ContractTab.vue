<script setup lang="ts">
/**
 * The effective contract, with provenance.
 *
 * This is the most important screen in the product. Precedence resolves as
 * Kind < Type < Object, and until now nothing rendered that: a field was simply
 * required or not, with no way to see which layer decided or what it overrode.
 * A governed system either explains itself here or it does not.
 */
import { computed, onMounted, ref, watch } from 'vue'

import Chip from '../../components/ui/Chip.vue'
import Empty from '../../components/ui/Empty.vue'
import Panel from '../../components/ui/Panel.vue'
import ProvenanceLayer from '../../components/ui/ProvenanceLayer.vue'
import * as api from '../../lib/api'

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
    error.value = caught instanceof Error ? caught.message : 'Could not resolve the contract.'
  } finally {
    loading.value = false
  }
}

onMounted(load)
watch(() => props.node, load)

const fields = computed(() => view.value?.contract ?? [])
const inherited = computed(() => fields.value.filter((field) => field.source_layer !== 'type').length)
const overridden = computed(() => fields.value.filter((field) => field.overridden_by.length).length)
</script>

<template>
  <Panel
    title="Effective contract"
    note="Every value with the layer that supplied it. An inherited field's data type can never be redefined by a higher layer — a different meaning requires a new field."
    flush
  >
    <template #actions>
      <Chip mono>{{ fields.length }} fields</Chip>
      <Chip v-if="inherited" mono tone="kind">{{ inherited }} inherited</Chip>
      <Chip v-if="overridden" mono tone="warn">{{ overridden }} overridden</Chip>
    </template>

    <p v-if="error" class="tab__error" role="alert">{{ error }}</p>
    <p v-else-if="loading" class="tab__loading">Resolving contract…</p>

    <Empty
      v-else-if="!fields.length"
      title="This Type's contract defines no fields"
      hint="Add a metadata group and fields to the Object Type, then publish a new revision."
    />

    <table v-else class="contract">
      <thead>
        <tr>
          <th>Field</th>
          <th>Type</th>
          <th>Required</th>
          <th>Provenance</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="field in fields" :key="field.field_key" :class="{ 'contract__off': !field.enabled }">
          <td>
            <span class="contract__label">{{ field.label }}</span>
            <span class="contract__key mono">{{ field.field_key }}</span>
          </td>
          <td>
            <Chip mono>{{ field.data_type }}</Chip>
            <Chip v-if="field.repeatable" mono tone="neutral">repeatable</Chip>
          </td>
          <td>
            <Chip v-if="field.required" tone="warn">required</Chip>
            <span v-else class="contract__muted">optional</span>
          </td>
          <td>
            <ProvenanceLayer :source-layer="field.source_layer" :overridden-by="field.overridden_by" />
          </td>
        </tr>
      </tbody>
    </table>
  </Panel>
</template>

<style scoped>
.tab__error {
  padding: 10px 13px;
  margin: 20px;
  border-radius: var(--radius);
  background: var(--block-wash);
  border: 1px solid var(--block-rule);
  color: var(--block);
  font-size: 12.5px;
}

.tab__loading {
  padding: 20px;
  font-size: 12.5px;
  color: var(--ink-soft);
}

.contract {
  width: 100%;
  border-collapse: collapse;
  font-size: 13px;
}

.contract thead th {
  text-align: left;
  padding: 10px 20px;
  background: var(--surface-sunk);
  border-bottom: 1px solid var(--rule-strong);
  font-family: var(--font-mono);
  font-size: 10px;
  font-weight: 500;
  letter-spacing: 0.11em;
  text-transform: uppercase;
  color: var(--ink-faint);
}

.contract tbody td {
  padding: 11px 20px;
  border-bottom: 1px solid var(--rule);
  vertical-align: top;
}

.contract tbody tr:last-child td {
  border-bottom: 0;
}

.contract__off {
  opacity: 0.5;
}

.contract__label {
  display: block;
  font-weight: 500;
}

.contract__key {
  display: block;
  font-size: 11px;
  color: var(--ink-faint);
}

.contract__muted {
  font-size: 12px;
  color: var(--ink-faint);
}
</style>
