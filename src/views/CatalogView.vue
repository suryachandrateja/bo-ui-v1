<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'

import Chip from '../components/ui/Chip.vue'
import ChoiceSelect from '../components/ui/ChoiceSelect.vue'
import Empty from '../components/ui/Empty.vue'
import Panel from '../components/ui/Panel.vue'
import * as api from '../lib/api'

const route = useRoute()
const router = useRouter()
const loading = ref(true)
const error = ref('')
const nodes = ref<api.NodeRow[]>([])
const revisions = ref<api.ContentRevisionListRow[]>([])
const kinds = ref<api.Kind[]>([])
const objectTypes = ref<api.ObjectTypeRow[]>([])

const search = ref(String(route.query.q ?? ''))
const kindFilter = ref(String(route.query.kind ?? ''))
const typeFilter = ref(String(route.query.type ?? ''))

onMounted(async () => {
  try {
    const [nodeRows, revisionRows, kindRows, typeRows] = await Promise.all([
      api.listNodes(),
      api.listContentRevisions(),
      api.listKinds(),
      api.listObjectTypes(),
    ])
    nodes.value = nodeRows
    revisions.value = revisionRows
    kinds.value = kindRows
    objectTypes.value = typeRows
  } catch (caught) {
    error.value = caught instanceof Error ? caught.message : 'We could not load business objects.'
  } finally {
    loading.value = false
  }
})

watch(
  () => route.query,
  (query) => {
    search.value = String(query.q ?? '')
    kindFilter.value = String(query.kind ?? '')
    typeFilter.value = String(query.type ?? '')
  },
)

watch([search, kindFilter, typeFilter], ([q, kind, type]) => {
  const query: Record<string, string> = {}
  if (q.trim()) query.q = q.trim()
  if (kind) query.kind = kind
  if (type) query.type = type
  if (JSON.stringify(query) !== JSON.stringify(route.query)) router.replace({ query })
})

const collections = computed(() => {
  const summaries = new Map<string, { name: string; label: string; objectCount: number }>()

  for (const kind of kinds.value.filter((row) => row.enabled)) {
    summaries.set(kind.name, {
      name: kind.name,
      label: kind.kind_name || kind.name,
      objectCount: 0,
    })
  }

  for (const node of nodes.value) {
    const summary = summaries.get(node.object_kind) ?? {
      name: node.object_kind,
      label: node.object_kind,
      objectCount: 0,
    }
    summary.objectCount += 1
    summaries.set(node.object_kind, summary)
  }

  return [...summaries.values()].sort((left, right) => left.label.localeCompare(right.label))
})

const currentCollection = computed(() =>
  collections.value.find((collection) => collection.name === kindFilter.value),
)
const singularLabel = computed(() => currentCollection.value?.label || kindFilter.value || 'Business object')
const pluralLabel = computed(() => pluralizeLabel(singularLabel.value))

const typeLabels = computed(
  () => new Map(objectTypes.value.map((type) => [type.name, type.type_name || type.name])),
)

const latestRevisions = computed(() => {
  const latest = new Map<string, api.ContentRevisionListRow>()
  for (const revision of revisions.value) {
    const current = latest.get(revision.node)
    const priority = revisionPriority(revision)
    const currentPriority = current ? revisionPriority(current) : -1
    if (
      !current ||
      priority > currentPriority ||
      (priority === currentPriority && revision.revision_number > current.revision_number)
    ) {
      latest.set(revision.node, revision)
    }
  }
  return latest
})

function revisionPriority(revision: api.ContentRevisionListRow) {
  if (revision.governance_state === 'Draft') return 3
  if (revision.governance_state === 'Approved' || revision.governance_state === 'Scheduled') return 2
  if (revision.governance_state === 'Active') return 1
  return 0
}

const availableTemplates = computed(() =>
  [
    ...new Set(
      nodes.value
        .filter((node) => !kindFilter.value || node.object_kind === kindFilter.value)
        .map((node) => node.object_type),
    ),
  ].sort(),
)
const typeOptions = computed(() =>
  availableTemplates.value.map((type) => ({ label: typeLabels.value.get(type) || type, value: type })),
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
      node.object_kind.toLowerCase().includes(term) ||
      node.object_type.toLowerCase().includes(term) ||
      (typeLabels.value.get(node.object_type) ?? '').toLowerCase().includes(term)
    )
  })
})

const showCollectionCards = computed(
  () => !kindFilter.value && !search.value.trim() && !typeFilter.value,
)

const countLabel = computed(() => {
  if (loading.value) return 'Loading'
  if (showCollectionCards.value) {
    return `${collections.value.length} ${collections.value.length === 1 ? 'collection' : 'collections'}`
  }
  if (kindFilter.value) {
    const label = visible.value.length === 1 ? singularLabel.value : pluralLabel.value
    return `${visible.value.length} ${label.toLowerCase()}`
  }
  return `${visible.value.length} ${visible.value.length === 1 ? 'item' : 'items'}`
})

function clearFilters() {
  search.value = ''
  typeFilter.value = ''
}

function plural(count: number, singular: string) {
  return `${count} ${count === 1 ? singular : `${singular}s`}`
}

function pluralizeLabel(label: string) {
  if (/ing$/i.test(label) || /s$/i.test(label)) return label
  if (/[^aeiou]y$/i.test(label)) return `${label.slice(0, -1)}ies`
  if (/(ch|sh|x|z)$/i.test(label)) return `${label}es`
  return `${label}s`
}

function latestRevision(node: api.NodeRow) {
  return latestRevisions.value.get(node.name)
}

function typeLabel(node: api.NodeRow) {
  return typeLabels.value.get(node.object_type) || node.object_type
}

function updateDate(node: api.NodeRow) {
  const revisionModified = latestRevision(node)?.modified
  return (revisionModified && revisionModified > node.modified ? revisionModified : node.modified).slice(0, 10)
}

function itemState(node: api.NodeRow) {
  const revision = latestRevision(node)
  if (revision?.governance_state === 'Draft') {
    return { label: 'Changes in progress', tone: 'draft' as const }
  }
  if (revision?.governance_state === 'Approved') {
    return { label: 'Approved', tone: 'allow' as const }
  }
  if (revision?.governance_state === 'Scheduled') {
    return { label: 'Scheduled', tone: 'warn' as const }
  }
  if (node.current_content_revision) return { label: 'Current', tone: 'published' as const }
  return { label: 'Ready to complete', tone: 'neutral' as const }
}
</script>

<template>
  <section class="library" aria-labelledby="business-objects-heading">
    <header class="library__head">
      <div class="library__heading">
        <RouterLink
          :to="{ name: kindFilter ? 'library.objects' : 'library' }"
          class="library__back"
        >
          <svg viewBox="0 0 20 20" aria-hidden="true"><path d="m12.5 4-6 6 6 6" /></svg>
          {{ kindFilter ? 'Business objects' : 'Library' }}
        </RouterLink>
        <h1 id="business-objects-heading">{{ kindFilter ? pluralLabel : 'Business objects' }}</h1>
      </div>
      <span class="library__count" aria-live="polite">{{ countLabel }}</span>
    </header>

    <p v-if="error" class="library__error" role="alert">{{ error }}</p>

    <section class="filters" aria-label="Business object filters">
      <div class="filters__search">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="11" cy="11" r="6.5" />
          <path d="m16 16 4 4" />
        </svg>
        <label class="sr-only" for="library-search">Search business objects</label>
        <input
          id="library-search"
          v-model="search"
          type="search"
          :placeholder="kindFilter ? `Search ${pluralLabel.toLowerCase()}` : 'Search objects'"
          autocomplete="off"
        />
      </div>

      <div v-if="kindFilter && availableTemplates.length > 1" class="filters__type">
        <label class="sr-only" for="library-type-filter">Filter by type</label>
        <ChoiceSelect
          :key="kindFilter"
          id="library-type-filter"
          v-model="typeFilter"
          :options="typeOptions"
          :placeholder="`All ${singularLabel.toLowerCase()} types`"
          compact
        />
      </div>

      <button v-if="search || typeFilter" type="button" class="filters__clear" @click="clearFilters">
        Clear filters
      </button>
    </section>

    <Panel v-if="loading && kindFilter" flush>
      <p class="library-state" role="status">Loading {{ pluralLabel.toLowerCase() }}…</p>
    </Panel>

    <div v-else-if="loading" class="collection-grid" aria-label="Loading business object collections">
      <span v-for="index in 4" :key="index" class="collection-card collection-card--loading" />
    </div>

    <Empty
      v-else-if="!collections.length"
      title="No business object collections yet"
      hint="Use New item to add the first entry."
    />

    <div v-else-if="showCollectionCards" class="collection-grid">
      <RouterLink
        v-for="(collection, index) in collections"
        :key="collection.name"
        :to="{ name: 'library.objects', query: { kind: collection.name } }"
        class="collection-card"
      >
        <span class="collection-card__mark" :class="`collection-card__mark--${(index % 4) + 1}`" aria-hidden="true">
          {{ collection.label.slice(0, 1) }}
        </span>
        <div class="collection-card__body">
          <h2>{{ pluralizeLabel(collection.label) }}</h2>
          <p>{{ plural(collection.objectCount, 'object') }}</p>
        </div>
        <svg class="collection-card__arrow" viewBox="0 0 20 20" aria-hidden="true">
          <path d="m7 4 6 6-6 6" />
        </svg>
      </RouterLink>
    </div>

    <Empty
      v-else-if="!visible.length"
      :title="
        search || typeFilter
          ? `No ${kindFilter ? pluralLabel.toLowerCase() : 'business objects'} match your search`
          : `No ${pluralLabel.toLowerCase()} yet`
      "
      :hint="search || typeFilter ? 'Try another search or clear the filters.' : 'Use New item to add the first entry.'"
    >
      <button v-if="search || typeFilter" type="button" class="empty-clear" @click="clearFilters">
        Clear filters
      </button>
    </Empty>

    <Panel v-else flush>
      <table class="library-table object-table">
        <caption>{{ kindFilter ? pluralLabel : 'Business object search results' }}</caption>
        <thead>
          <tr>
            <th scope="col">{{ singularLabel }}</th>
            <th scope="col">{{ singularLabel }} Code</th>
            <th scope="col">{{ singularLabel }} Type</th>
            <th scope="col">Version</th>
            <th scope="col">Version Code</th>
            <th scope="col">Status</th>
            <th scope="col">Update Date</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="node in visible" :key="node.name">
            <td :data-label="singularLabel">
              <RouterLink
                :to="{ name: 'object.content', params: { node: node.name } }"
                class="library-table__primary"
              >
                {{ node.display_name || node.name }}
              </RouterLink>
              <Chip v-if="!kindFilter" tone="kind">{{ node.object_kind }}</Chip>
            </td>
            <td :data-label="`${singularLabel} Code`" class="object-table__code">{{ node.name }}</td>
            <td :data-label="`${singularLabel} Type`">{{ typeLabel(node) }}</td>
            <td data-label="Version">{{ latestRevision(node)?.business_version ?? '—' }}</td>
            <td data-label="Version Code" class="object-table__code">{{ latestRevision(node)?.name ?? '—' }}</td>
            <td data-label="Status">
              <Chip :tone="itemState(node).tone">{{ itemState(node).label }}</Chip>
            </td>
            <td data-label="Update Date">{{ updateDate(node) }}</td>
          </tr>
        </tbody>
      </table>
    </Panel>
  </section>
</template>

<style scoped>
.library {
  display: flex;
  flex-direction: column;
  gap: 24px;
}

.library__head {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 24px;
}

.library__head h1 {
  font-size: 26px;
  letter-spacing: -0.02em;
}

.library__heading {
  display: flex;
  flex-direction: column;
  gap: 5px;
  min-width: 0;
}

.library__back {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  width: fit-content;
  color: var(--ink-soft);
  font-size: 11.5px;
  font-weight: 600;
  text-decoration: none;
}

.library__back:hover { color: var(--accent-strong); }

.library__back svg {
  width: 14px;
  fill: none;
  stroke: currentColor;
  stroke-linecap: round;
  stroke-linejoin: round;
  stroke-width: 1.7;
}

.library__count {
  flex: none;
  color: var(--ink-faint);
  font-size: 12px;
  font-variant-numeric: tabular-nums;
}

.library__error {
  padding: 11px 14px;
  border: 1px solid var(--block-rule);
  border-radius: var(--radius);
  background: var(--block-wash);
  color: var(--block);
  font-size: 12.5px;
}

.filters {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 9px;
  padding: 12px;
  border: 1px solid var(--rule);
  border-radius: 12px;
  background: var(--surface);
  box-shadow: var(--shadow-sm);
}

.filters__search {
  display: flex;
  align-items: center;
  min-width: 240px;
  flex: 1;
  min-height: 40px;
  padding: 0 11px;
  border: 1px solid var(--rule-strong);
  border-radius: var(--radius);
  background: var(--ground);
}

.filters__search:focus-within {
  border-color: var(--focus);
  box-shadow: 0 0 0 2px color-mix(in srgb, var(--focus) 15%, transparent);
}

.filters__search svg {
  width: 17px;
  fill: none;
  stroke: var(--ink-faint);
  stroke-linecap: round;
  stroke-width: 1.7;
}

.filters__search input {
  min-width: 0;
  align-self: stretch;
  flex: 1;
  padding: 0 8px;
  border: 0;
  outline: 0;
  background: transparent;
  font-size: 12.5px;
}

.filters__clear {
  min-height: 34px;
  padding: 5px 10px;
  border: 1px solid transparent;
  border-radius: var(--radius);
  background: transparent;
  color: var(--ink-soft);
  font-size: 12px;
  font-weight: 600;
}

.filters__clear:hover { background: var(--surface-hover); color: var(--ink); }

.filters__type { min-width: 150px; }

.collection-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 14px;
}

.collection-card {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  align-items: center;
  gap: 14px;
  min-height: 132px;
  padding: 20px;
  border: 1px solid var(--rule);
  border-radius: 12px;
  background: var(--surface);
  color: var(--ink);
  box-shadow: var(--shadow-sm);
  text-decoration: none;
  transition: transform var(--duration) var(--ease), border-color var(--duration) var(--ease),
    box-shadow var(--duration) var(--ease);
}

.collection-card:hover {
  transform: translateY(-2px);
  border-color: var(--accent-soft);
  box-shadow: var(--shadow);
}

.collection-card__mark {
  display: grid;
  place-items: center;
  width: 46px;
  height: 46px;
  border-radius: 12px;
  background: var(--accent-wash);
  color: var(--accent-strong);
  font-size: 17px;
  font-weight: 700;
}

.collection-card__mark--2 { background: var(--warm-wash); color: var(--warm); }
.collection-card__mark--3 { background: var(--layer-type-wash); color: var(--layer-kind); }
.collection-card__mark--4 { background: var(--allow-wash); color: var(--allow); }

.collection-card__body { min-width: 0; }
.collection-card__body h2 { font-size: 16px; line-height: 1.25; }
.collection-card__body p {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
  margin-top: 7px;
  color: var(--ink-faint);
  font-size: 11.5px;
}

.collection-card__arrow {
  width: 18px;
  fill: none;
  stroke: var(--ink-faint);
  stroke-linecap: round;
  stroke-linejoin: round;
  stroke-width: 1.6;
}

.object-table__code {
  overflow-wrap: anywhere;
  font-family: var(--font-mono);
  font-size: 11px;
}

.collection-card--loading {
  background: linear-gradient(90deg, var(--surface-sunk), var(--surface), var(--surface-sunk));
  background-size: 200% 100%;
  animation: shimmer 1.2s linear infinite;
}

@keyframes shimmer { to { background-position: -200% 0; } }

.empty-clear {
  min-height: 36px;
  padding: 6px 12px;
  border: 1px solid var(--rule-strong);
  border-radius: var(--radius);
  background: var(--surface);
  font-size: 12.5px;
}

@media (max-width: 920px) {
  .collection-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}

@media (max-width: 1000px) {
  .object-table,
  .object-table tbody,
  .object-table tr,
  .object-table td {
    display: block;
    width: 100%;
  }

  .object-table thead {
    position: absolute;
    width: 1px;
    height: 1px;
    margin: -1px;
    overflow: hidden;
    clip: rect(0, 0, 0, 0);
  }

  .object-table tbody tr {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 12px 16px;
    padding: 14px;
    border-bottom: 1px solid var(--rule);
  }

  .object-table tbody tr:last-child { border-bottom: 0; }

  .object-table tbody td {
    min-width: 0;
    padding: 0;
    border: 0;
  }

  .object-table tbody td::before {
    display: block;
    margin-bottom: 3px;
    color: var(--ink-faint);
    content: attr(data-label);
    font-family: var(--font-mono);
    font-size: 9px;
    font-weight: 500;
    letter-spacing: 0.08em;
    text-transform: uppercase;
  }
}

@media (max-width: 620px) {
  .library__head { align-items: flex-start; flex-direction: column; gap: 8px; }
  .library__head h1 { font-size: 24px; }
  .filters { align-items: stretch; }
  .filters__search { flex-basis: 100%; }
  .filters__type { flex: 1; }
  .collection-grid { grid-template-columns: 1fr; }
  .collection-card { min-height: 112px; padding: 16px; }
}

@media (max-width: 420px) {
  .object-table tbody tr { grid-template-columns: minmax(0, 1fr); }
}
</style>
