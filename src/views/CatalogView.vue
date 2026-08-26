<script setup lang="ts">
/**
 * One faceted list for every named object, of every Kind.
 *
 * This is the uniform Node Registry paying an interface dividend: because
 * identity for every object across every Kind lives in one table, Catalog is a
 * single query surface. Kinds are filters here, never navigation -- a Kind the
 * deployment adds tomorrow shows up as another facet with no code change.
 */
import { computed, onMounted, ref } from 'vue'
import { RouterLink } from 'vue-router'

import Chip from '../components/ui/Chip.vue'
import Empty from '../components/ui/Empty.vue'
import Identifier from '../components/ui/Identifier.vue'
import Panel from '../components/ui/Panel.vue'
import * as api from '../lib/api'

const loading = ref(true)
const error = ref('')
const nodes = ref<api.NodeRow[]>([])
const drafts = ref<Set<string>>(new Set())

const search = ref('')
const kindFilter = ref('')
const typeFilter = ref('')

onMounted(async () => {
  try {
    const [nodeRows, draftRows] = await Promise.all([api.listNodes(), api.listOpenDrafts()])
    nodes.value = nodeRows
    drafts.value = new Set(draftRows.map((row) => row.node))
  } catch (caught) {
    error.value = caught instanceof Error ? caught.message : 'Could not load the catalog.'
  } finally {
    loading.value = false
  }
})

/** Facets are derived from the data, so they cannot drift from it. */
const kinds = computed(() => [...new Set(nodes.value.map((node) => node.object_kind))].sort())
const objectTypes = computed(() =>
  [
    ...new Set(
      nodes.value
        .filter((node) => !kindFilter.value || node.object_kind === kindFilter.value)
        .map((node) => node.object_type),
    ),
  ].sort(),
)

const visible = computed(() => {
  const term = search.value.trim().toLowerCase()
  return nodes.value.filter((node) => {
    if (kindFilter.value && node.object_kind !== kindFilter.value) return false
    if (typeFilter.value && node.object_type !== typeFilter.value) return false
    if (!term) return true
    return (
      (node.display_name ?? '').toLowerCase().includes(term) ||
      node.name.toLowerCase().includes(term) ||
      node.object_type.toLowerCase().includes(term)
    )
  })
})

function clear() {
  search.value = ''
  kindFilter.value = ''
  typeFilter.value = ''
}
</script>

<template>
  <div class="catalog">
    <header class="catalog__head">
      <div>
        <p class="eyebrow">Catalog</p>
        <h1>Named business objects</h1>
      </div>
      <span class="catalog__count tnum mono">{{ visible.length }} / {{ nodes.length }}</span>
    </header>

    <p v-if="error" class="catalog__error" role="alert">{{ error }}</p>

    <div class="facets">
      <input v-model="search" class="facets__search" type="search" placeholder="Search name, identifier or type" />

      <div class="facets__group" role="group" aria-label="Filter by Object Kind">
        <button
          type="button"
          class="facet"
          :class="{ 'facet--on': !kindFilter }"
          @click="kindFilter = ''; typeFilter = ''"
        >
          All kinds
        </button>
        <button
          v-for="kind in kinds"
          :key="kind"
          type="button"
          class="facet"
          :class="{ 'facet--on': kindFilter === kind }"
          @click="kindFilter = kind; typeFilter = ''"
        >
          {{ kind }}
        </button>
      </div>

      <select v-if="objectTypes.length > 1" v-model="typeFilter" class="facets__select">
        <option value="">All types</option>
        <option v-for="type in objectTypes" :key="type" :value="type">{{ type }}</option>
      </select>

      <button v-if="search || kindFilter || typeFilter" type="button" class="facets__clear" @click="clear">
        Clear
      </button>
    </div>

    <Panel flush>
      <Empty
        v-if="!loading && !visible.length"
        :title="nodes.length ? 'Nothing matches these filters' : 'No named objects yet'"
        :hint="
          nodes.length
            ? 'Adjust or clear the facets above.'
            : 'A named object is created against a published Object Type revision.'
        "
      />
      <table v-else class="dtable">
        <thead>
          <tr>
            <th>Object</th>
            <th>Kind</th>
            <th>Type</th>
            <th>State</th>
            <th>Identity</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="node in visible" :key="node.name">
            <td>
              <RouterLink :to="{ name: 'object', params: { node: node.name } }" class="grid__link">
                {{ node.display_name || node.name }}
              </RouterLink>
            </td>
            <td><Chip tone="kind">{{ node.object_kind }}</Chip></td>
            <td class="mono grid__muted">{{ node.object_type }}</td>
            <td>
              <Chip v-if="drafts.has(node.name)" tone="draft">Draft open</Chip>
              <Chip v-else-if="node.current_content_revision" tone="published">Published</Chip>
              <Chip v-else tone="neutral">No content</Chip>
            </td>
            <td><Identifier :value="node.name" truncate /></td>
          </tr>
        </tbody>
      </table>
    </Panel>
  </div>
</template>

<style scoped>
.catalog {
  display: flex;
  flex-direction: column;
  gap: 18px;
}

.catalog__head {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 16px;
}

.catalog__head h1 {
  font-size: 22px;
  margin-top: 4px;
}

.catalog__count {
  font-size: 12px;
  color: var(--ink-faint);
}

.catalog__error {
  padding: 10px 13px;
  border-radius: var(--radius);
  background: var(--block-wash);
  border: 1px solid var(--block-rule);
  color: var(--block);
  font-size: 12.5px;
}

.facets {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.facets__search {
  flex: 1;
  min-width: 220px;
  padding: 7px 11px;
  border-radius: var(--radius);
  border: 1px solid var(--rule-strong);
  background: var(--surface);
  font-size: 13px;
}

.facets__group {
  display: flex;
  gap: 3px;
  padding: 3px;
  background: var(--surface-sunk);
  border: 1px solid var(--rule);
  border-radius: var(--radius);
}

.facet {
  padding: 4px 10px;
  border: 0;
  border-radius: var(--radius-sm);
  background: none;
  color: var(--ink-soft);
  font-size: 12px;
  font-weight: 500;
  transition: background var(--duration) var(--ease), color var(--duration) var(--ease);
}

.facet:hover {
  color: var(--ink);
}

.facet--on {
  background: var(--surface);
  color: var(--layer-kind);
  box-shadow: var(--shadow-sm);
}

.facets__select,
.facets__clear {
  padding: 6px 10px;
  border-radius: var(--radius);
  border: 1px solid var(--rule-strong);
  background: var(--surface);
  font-size: 12.5px;
}

.facets__clear {
  color: var(--ink-soft);
}

.dtable {
  width: 100%;
  border-collapse: collapse;
  font-size: 13px;
}

.dtable thead th {
  text-align: left;
  padding: 10px 16px;
  background: var(--surface-sunk);
  border-bottom: 1px solid var(--rule-strong);
  font-family: var(--font-mono);
  font-size: 10px;
  font-weight: 500;
  letter-spacing: 0.11em;
  text-transform: uppercase;
  color: var(--ink-faint);
  white-space: nowrap;
}

.dtable tbody td {
  padding: 10px 16px;
  border-bottom: 1px solid var(--rule);
  vertical-align: middle;
}

.dtable tbody tr:last-child td {
  border-bottom: 0;
}

.dtable tbody tr:hover {
  background: var(--surface-hover);
}

.grid__link {
  font-weight: 500;
  color: var(--ink);
  text-decoration: none;
}

.grid__link:hover {
  color: var(--layer-type);
  text-decoration: underline;
}

.grid__muted {
  color: var(--ink-faint);
  font-size: 11.5px;
}
</style>
