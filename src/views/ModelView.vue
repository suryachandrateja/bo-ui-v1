<script setup lang="ts">
/**
 * The definition plane. Object Types grouped by Kind, and the relationship
 * definitions available to them.
 *
 * Kinds group here rather than navigate, so a Kind the deployment adds appears
 * without a code change.
 */
import { computed, onMounted, ref } from 'vue'

import Chip from '../components/ui/Chip.vue'
import Empty from '../components/ui/Empty.vue'
import Identifier from '../components/ui/Identifier.vue'
import Panel from '../components/ui/Panel.vue'
import * as api from '../lib/api'

const loading = ref(true)
const error = ref('')
const types = ref<api.ObjectTypeRow[]>([])
const links = ref<api.LinkDefinitionRow[]>([])
const kinds = ref<api.Kind[]>([])

onMounted(async () => {
  try {
    const [typeRows, linkRows, kindRows] = await Promise.all([
      api.listObjectTypes(),
      api.listLinkDefinitions(),
      api.listKinds(),
    ])
    types.value = typeRows
    links.value = linkRows
    kinds.value = kindRows
  } catch (caught) {
    error.value = caught instanceof Error ? caught.message : 'Could not load the model.'
  } finally {
    loading.value = false
  }
})

const grouped = computed(() => {
  const byKind = new Map<string, api.ObjectTypeRow[]>()
  for (const kind of kinds.value) byKind.set(kind.name, [])
  for (const type of types.value) {
    if (!byKind.has(type.object_kind)) byKind.set(type.object_kind, [])
    byKind.get(type.object_kind)!.push(type)
  }
  return [...byKind.entries()].sort(([a], [b]) => a.localeCompare(b))
})
</script>

<template>
  <div class="model">
    <header>
      <p class="eyebrow">Model</p>
      <h1>Definitions</h1>
      <p class="model__lede">
        Object Kinds are deployment-local configuration. Publishing an Object Type materialises its own table;
        publishing a relationship definition materialises one table shared by every edge of it.
      </p>
    </header>

    <p v-if="error" class="model__error" role="alert">{{ error }}</p>

    <Panel v-for="[kind, kindTypes] in grouped" :key="kind" :title="kind" flush>
      <template #actions><Chip mono>{{ kindTypes.length }} types</Chip></template>
      <Empty v-if="!kindTypes.length" title="No Object Types under this Kind yet" />
      <table v-else class="dtable">
        <thead>
          <tr><th>Type</th><th>State</th><th>Generated table</th></tr>
        </thead>
        <tbody>
          <tr v-for="type in kindTypes" :key="type.name">
            <td>
              <span class="grid__name">{{ type.type_name }}</span>
              <span class="grid__code mono">{{ type.name }}</span>
            </td>
            <td>
              <Chip :tone="type.definition_state === 'Published' ? 'published' : 'draft'">
                {{ type.definition_state }}
              </Chip>
            </td>
            <td><Identifier :value="type.generated_doctype" truncate /></td>
          </tr>
        </tbody>
      </table>
    </Panel>

    <Panel title="Relationship definitions" note="One generated table per definition, reused by every edge." flush>
      <template #actions><Chip mono>{{ links.length }}</Chip></template>
      <Empty
        v-if="!loading && !links.length"
        title="No relationship definitions yet"
        hint="A definition declares canonical direction, eligible endpoints, and the four cardinality bounds."
      />
      <table v-else class="dtable">
        <thead>
          <tr><th>Definition</th><th>Reads</th><th>State</th><th>Generated table</th></tr>
        </thead>
        <tbody>
          <tr v-for="link in links" :key="link.name">
            <td>
              <span class="grid__name">{{ link.link_name }}</span>
              <span class="grid__code mono">{{ link.name }}</span>
            </td>
            <td class="grid__reads">
              <Chip mono tone="kind">{{ link.forward_label }}</Chip>
              <span aria-hidden="true">·</span>
              <Chip mono>{{ link.inverse_label }}</Chip>
            </td>
            <td>
              <Chip :tone="link.definition_state === 'Published' ? 'published' : 'draft'">
                {{ link.definition_state }}
              </Chip>
            </td>
            <td><Identifier :value="link.generated_doctype" truncate /></td>
          </tr>
        </tbody>
      </table>
    </Panel>
  </div>
</template>

<style scoped>
.model {
  display: flex;
  flex-direction: column;
  gap: 18px;
}

.model h1 {
  font-size: 22px;
  margin-top: 4px;
}

.model__lede {
  margin-top: 8px;
  font-size: 13px;
  color: var(--ink-soft);
  max-width: 78ch;
}

.model__error {
  padding: 10px 13px;
  border-radius: var(--radius);
  background: var(--block-wash);
  border: 1px solid var(--block-rule);
  color: var(--block);
  font-size: 12.5px;
}

.dtable {
  width: 100%;
  border-collapse: collapse;
  font-size: 13px;
}

.dtable thead th {
  text-align: left;
  padding: 9px 20px;
  background: var(--surface-sunk);
  border-bottom: 1px solid var(--rule-strong);
  font-family: var(--font-mono);
  font-size: 10px;
  font-weight: 500;
  letter-spacing: 0.11em;
  text-transform: uppercase;
  color: var(--ink-faint);
}

.dtable tbody td {
  padding: 10px 20px;
  border-bottom: 1px solid var(--rule);
  vertical-align: middle;
}

.dtable tbody tr:last-child td {
  border-bottom: 0;
}

.grid__name {
  display: block;
  font-weight: 500;
}

.grid__code {
  display: block;
  font-size: 11px;
  color: var(--ink-faint);
}

.grid__reads {
  display: flex;
  align-items: center;
  gap: 6px;
  color: var(--ink-faint);
}
</style>
