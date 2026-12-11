<script setup lang="ts">
import { storeToRefs } from 'pinia'
import { computed, onMounted, ref, watch } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'

import ConnectedModel from '../components/landscape/ConnectedModel.vue'
import LandscapeNav from '../components/landscape/LandscapeNav.vue'
import Btn from '../components/ui/Btn.vue'
import Chip from '../components/ui/Chip.vue'
import ChoiceSelect from '../components/ui/ChoiceSelect.vue'
import Empty from '../components/ui/Empty.vue'
import Panel from '../components/ui/Panel.vue'
import * as api from '../lib/api'
import { ENTIRE_BANK_LENS_ID, useAudienceLens } from '../stores/audienceLens'

type ObjectKindSummary = {
  name: string
  label: string
  description: string
  objectCount: number
  templateCount: number
  attentionCount: number
}

const EMPTY_SUMMARY: api.LandscapeSnapshot['summary'] = {
  area_count: 0,
  object_count: 0,
  template_count: 0,
  attention_count: 0,
  draft_count: 0,
  release_count: 0,
}

const route = useRoute()
const router = useRouter()
const lensStore = useAudienceLens()
const { activeLens, backendAvailable: savedLensesAvailable } = storeToRefs(lensStore)

const loading = ref(true)
const loadingMore = ref(false)
const error = ref('')
const snapshot = ref<api.LandscapeSnapshot | null>(null)
const nodes = ref<api.LandscapeItem[]>([])
const objectTypes = ref<api.ObjectTypeRow[]>([])
const classificationValues = ref<api.ClassificationValueRow[]>([])
const nextCursor = ref<string | null>(null)
const filteredTotal = ref(0)
const loadMoreError = ref('')
const search = ref(String(route.query.q ?? ''))
const kindFilter = ref(String(route.query.kind ?? ''))
const typeFilter = ref(String(route.query.type ?? ''))
const classificationFilter = ref(String(route.query.classification ?? ''))
let landscapeRequest = 0

const routeKind = computed(() => String(route.params.kind ?? ''))
const isBusinessObjects = computed(() => route.name === 'landscape.objects')
const browseMode = computed(() => Boolean(routeKind.value) || isBusinessObjects.value)
const browseKind = computed(() => routeKind.value || kindFilter.value)
const selectedLens = computed(() =>
  activeLens.value.id === ENTIRE_BANK_LENS_ID || !savedLensesAvailable.value
    ? undefined
    : activeLens.value.id,
)
const legacyAudience = computed(() =>
  activeLens.value.id !== ENTIRE_BANK_LENS_ID && !savedLensesAvailable.value
    ? activeLens.value.audiences[0]?.name
    : undefined,
)
const summary = computed(() => snapshot.value?.summary ?? EMPTY_SUMMARY)
const typeLabels = computed(
  () => new Map(objectTypes.value.map((type) => [type.name, type.type_name || type.name])),
)

const objectKinds = computed<ObjectKindSummary[]>(() =>
  (snapshot.value?.areas ?? []).map((area) => ({
    name: area.object_kind,
    label: area.name || area.object_kind,
    description: area.description?.trim() || 'A supported object kind in the banking landscape.',
    objectCount: area.object_count,
    templateCount: area.template_count,
    attentionCount: area.attention_count,
  })),
)

const currentObjectKind = computed(() =>
  objectKinds.value.find((objectKind) => objectKind.name === routeKind.value),
)
const singularLabel = computed(
  () => currentObjectKind.value?.label || routeKind.value || 'Business object',
)
const pluralLabel = computed(() => pluralizeLabel(singularLabel.value))
const browseKindLabel = computed(
  () =>
    currentObjectKind.value?.label ||
    objectKinds.value.find((objectKind) => objectKind.name === kindFilter.value)?.label ||
    singularLabel.value,
)
const kindOptions = computed(() =>
  objectKinds.value.map((objectKind) => ({ label: objectKind.label, value: objectKind.name })),
)
const availableTemplates = computed(() => {
  const names = new Set(objectTypes.value.map((type) => type.name))
  for (const node of nodes.value) names.add(node.object_type)
  return [...names].sort((left, right) => typeLabelByName(left).localeCompare(typeLabelByName(right)))
})
const typeOptions = computed(() =>
  availableTemplates.value.map((type) => ({ label: typeLabelByName(type), value: type })),
)
const classificationOptions = computed(() =>
  [...classificationValues.value]
    .sort((left, right) =>
      (left.scheme_label || left.scheme).localeCompare(right.scheme_label || right.scheme) ||
      left.label.localeCompare(right.label),
    )
    .map((value) => ({
      value: value.name,
      label: value.label,
      group: value.scheme_label || value.scheme,
    })),
)
const visibleNodes = computed(() => nodes.value)
const hasBrowseFilters = computed(() =>
  Boolean(search.value || kindFilter.value || typeFilter.value || classificationFilter.value),
)
const attentionNodes = computed(() => snapshot.value?.attention.slice(0, 6) ?? [])
const inProgressCount = computed(() => summary.value.draft_count)
const awaitingReleaseCount = computed(() => summary.value.release_count)
const countLabel = computed(() => {
  if (loading.value) return 'Loading'
  if (isBusinessObjects.value) {
    return `${filteredTotal.value} ${filteredTotal.value === 1 ? 'business object' : 'business objects'}`
  }
  if (!routeKind.value) {
    return `${objectKinds.value.length} ${objectKinds.value.length === 1 ? 'object kind' : 'object kinds'}`
  }
  return `${filteredTotal.value} ${filteredTotal.value === 1 ? singularLabel.value : pluralLabel.value}`
})

onMounted(() => {
  void loadLandscape()
})

watch(
  () => [route.query.q, route.query.kind, route.query.type, route.query.classification],
  ([q, kind, type, classification]) => {
    search.value = String(q ?? '')
    kindFilter.value = String(kind ?? '')
    typeFilter.value = String(type ?? '')
    classificationFilter.value = String(classification ?? '')
  },
)

watch([search, kindFilter, typeFilter, classificationFilter], ([q, kind, type, classification]) => {
  if (!browseMode.value) return
  const query: Record<string, string> = {}
  if (q.trim()) query.q = q.trim()
  if (isBusinessObjects.value && kind) query.kind = kind
  if (type) query.type = type
  if (classification) query.classification = classification
  if (JSON.stringify(query) !== JSON.stringify(route.query)) void router.replace({ query })
})

watch(
  () => [route.name, routeKind.value, route.query.q, route.query.kind, route.query.type, route.query.classification, activeLens.value.id],
  () => void loadLandscape(),
)

async function loadLandscape() {
  const request = ++landscapeRequest
  const kind = routeKind.value
  const requestedKind = kind || (isBusinessObjects.value ? String(route.query.kind ?? '') : '')
  const requestedSearch = String(route.query.q ?? '')
  const requestedType = String(route.query.type ?? '')
  const requestedClassification = String(route.query.classification ?? '')
  loading.value = true
  error.value = ''
  loadMoreError.value = ''
  try {
    const [home, valueRows] = await Promise.all([
      api.getLandscapeSnapshot({
        lens: selectedLens.value,
        audience: legacyAudience.value,
        pageSize: 50,
      }),
      classificationValues.value.length
        ? Promise.resolve(classificationValues.value)
        : api.listClassificationValues({ states: ['Active'], includeUsageCounts: false }),
    ])
    if (request !== landscapeRequest) return
    classificationValues.value = valueRows

    const requestedKinds = requestedKind
      ? [requestedKind]
      : isBusinessObjects.value
        ? home.areas.map((area) => area.object_kind)
        : undefined
    const [detail, typeRows] = browseMode.value
      ? await Promise.all([
          api.getLandscapeSnapshot({
            lens: selectedLens.value,
            audience: legacyAudience.value,
            objectKinds: requestedKinds,
            objectTypes: requestedType ? [requestedType] : undefined,
            classificationValues: requestedClassification ? [requestedClassification] : undefined,
            search: requestedSearch,
            pageSize: 50,
          }),
          requestedKind ? api.listObjectTypesForKind(requestedKind) : Promise.resolve([]),
        ])
      : [null, []]
    if (request !== landscapeRequest) return

    snapshot.value = home
    nodes.value = detail?.items ?? []
    objectTypes.value = typeRows
    nextCursor.value = detail?.next_cursor ?? null
    filteredTotal.value = detail?.summary.object_count ?? home.summary.object_count

    if (requestedType && !typeRows.some((type) => type.name === requestedType)) {
      typeFilter.value = ''
    }
  } catch (caught) {
    if (request !== landscapeRequest) return
    error.value = caught instanceof Error ? caught.message : 'We could not load the banking landscape.'
  } finally {
    if (request === landscapeRequest) loading.value = false
  }
}

async function loadMore() {
  if (!browseMode.value || !nextCursor.value || loadingMore.value) return
  const request = landscapeRequest
  const cursor = nextCursor.value
  loadingMore.value = true
  loadMoreError.value = ''
  try {
    const page = await api.getLandscapeSnapshot({
      lens: selectedLens.value,
      audience: legacyAudience.value,
      objectKinds: browseKind.value
        ? [browseKind.value]
        : isBusinessObjects.value
          ? objectKinds.value.map((objectKind) => objectKind.name)
          : undefined,
      objectTypes: typeFilter.value ? [typeFilter.value] : undefined,
      search: search.value,
      classificationValues: classificationFilter.value ? [classificationFilter.value] : undefined,
      cursor,
      pageSize: 50,
    })
    if (request !== landscapeRequest) return
    const existing = new Set(nodes.value.map((node) => node.name))
    nodes.value.push(...page.items.filter((node) => !existing.has(node.name)))
    nextCursor.value = page.next_cursor ?? null
    filteredTotal.value = page.summary.object_count
  } catch (caught) {
    if (request !== landscapeRequest) return
    loadMoreError.value = caught instanceof Error ? caught.message : 'More objects could not be loaded.'
  } finally {
    if (request === landscapeRequest) loadingMore.value = false
  }
}

function resetLens() {
  lensStore.select(ENTIRE_BANK_LENS_ID)
}

function clearFilters() {
  search.value = ''
  kindFilter.value = ''
  typeFilter.value = ''
  classificationFilter.value = ''
}

function changeState(node: api.LandscapeItem) {
  if (node.governance_state === 'Draft') {
    return { label: 'Changes in progress', tone: 'draft' as const }
  }
  if (node.governance_state === 'Approved') {
    return { label: 'Approved', tone: 'allow' as const }
  }
  if (node.governance_state === 'Scheduled') {
    return { label: 'Scheduled', tone: 'warn' as const }
  }
  return { label: 'No open change', tone: 'neutral' as const }
}

function objectState(node: api.LandscapeItem) {
  return {
    label: node.lifecycle_state || 'Not set',
    tone: node.lifecycle_state ? ('published' as const) : ('neutral' as const),
  }
}

function typeLabelByName(type: string) {
  return typeLabels.value.get(type) || type
}

function updateDate(node: api.LandscapeItem) {
  return node.modified.slice(0, 10)
}

function matchedAudiences(node: api.LandscapeItem) {
  return node.matched_audiences ?? []
}

function classificationLabel(item: api.ClassificationReference) {
  return `${item.scheme_label || item.scheme}: ${item.label}`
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
</script>

<template>
  <section class="landscape" aria-labelledby="landscape-heading">
    <LandscapeNav />
    <header class="landscape__head">
      <div class="landscape__heading">
        <RouterLink v-if="routeKind" :to="{ name: 'landscape' }" class="landscape__back">
          <svg viewBox="0 0 20 20" aria-hidden="true"><path d="m12.5 4-6 6 6 6" /></svg>
          Banking landscape
        </RouterLink>
        <p v-else class="eyebrow">{{ isBusinessObjects ? 'Landscape' : 'Operating model' }}</p>
        <h1 id="landscape-heading">
          {{ routeKind ? pluralLabel : isBusinessObjects ? 'Business objects' : 'Banking landscape' }}
        </h1>
        <p class="landscape__intro">
          <template v-if="routeKind && currentObjectKind">{{ currentObjectKind.description }}</template>
          <template v-else-if="routeKind">Browse this object kind and its governed business objects.</template>
          <template v-else-if="isBusinessObjects">Find governed bank objects across every supported Object Kind.</template>
          <template v-else>Explore the bank’s governed business objects, their relationships, and work that needs attention.</template>
        </p>
      </div>
      <div class="landscape__context">
        <span class="landscape__count" aria-live="polite">{{ countLabel }}</span>
        <span class="landscape__lens">Viewing <strong>{{ activeLens.label }}</strong></span>
        <span v-if="activeLens.audiences.length" class="landscape__traits">
          <span>{{ activeLens.matchMode }}</span>
          {{ activeLens.audiences.map((item) => item.label).join(' + ') }}
        </span>
      </div>
    </header>

    <template v-if="loading">
      <p class="sr-only" role="status">Loading the banking landscape…</p>
      <Panel v-if="browseMode" flush>
        <p class="landscape-state">Loading {{ pluralLabel.toLowerCase() }}…</p>
      </Panel>
      <template v-else>
        <div class="landscape-metrics" aria-hidden="true">
          <span v-for="index in 4" :key="`metric-${index}`" class="metric-card metric-card--loading" />
        </div>
        <div class="area-grid" aria-hidden="true">
          <span v-for="index in 6" :key="`area-${index}`" class="area-card area-card--loading" />
        </div>
      </template>
    </template>

    <div v-else-if="error" class="landscape-error" role="alert">
      <div>
        <strong>Landscape unavailable</strong>
        <p>{{ error }}</p>
      </div>
      <Btn size="sm" @click="loadLandscape">Try again</Btn>
    </div>

    <template v-else-if="browseMode">
      <Empty
        v-if="routeKind && !currentObjectKind"
        title="This object kind is not available"
        hint="It may have been renamed, disabled, or removed. Return to the landscape to choose an available object kind."
      >
        <RouterLink :to="{ name: 'landscape' }" class="landscape-link-button">View landscape</RouterLink>
      </Empty>

      <template v-else>
        <section class="landscape-filters" aria-label="Business object filters">
          <div class="landscape-search">
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <circle cx="11" cy="11" r="6.5" />
              <path d="m16 16 4 4" />
            </svg>
            <label class="sr-only" for="landscape-search">Search {{ pluralLabel.toLowerCase() }}</label>
            <input
              id="landscape-search"
              v-model="search"
              type="search"
              :placeholder="`Search ${pluralLabel.toLowerCase()}`"
              autocomplete="off"
            />
          </div>

          <div v-if="isBusinessObjects" class="landscape-filter-type">
            <label class="sr-only" for="landscape-kind-filter">Filter by Object Kind</label>
            <ChoiceSelect
              id="landscape-kind-filter"
              v-model="kindFilter"
              :options="kindOptions"
              placeholder="All Object Kinds"
              compact
            />
          </div>

          <div v-if="browseKind && availableTemplates.length > 1" class="landscape-filter-type">
            <label class="sr-only" for="landscape-type-filter">Filter by Object Type</label>
            <ChoiceSelect
              :key="routeKind"
              id="landscape-type-filter"
              v-model="typeFilter"
              :options="typeOptions"
              :placeholder="`All ${browseKindLabel} Object Types`"
              compact
            />
          </div>

          <div v-if="classificationOptions.length" class="landscape-filter-type">
            <label class="sr-only" for="landscape-classification-filter">Filter by business classification</label>
            <ChoiceSelect
              id="landscape-classification-filter"
              v-model="classificationFilter"
              :options="classificationOptions"
              placeholder="All classifications"
              compact
            />
          </div>

          <button
            v-if="hasBrowseFilters"
            type="button"
            class="landscape-filter-clear"
            @click="clearFilters"
          >
            Clear filters
          </button>
        </section>

        <Empty
          v-if="!visibleNodes.length"
          :title="
            hasBrowseFilters
              ? `No ${pluralLabel.toLowerCase()} match your filters`
              : selectedLens
                ? `No ${pluralLabel.toLowerCase()} are included in ${activeLens.label}`
              : `No ${pluralLabel.toLowerCase()} yet`
          "
          :hint="
            hasBrowseFilters
              ? 'Try another search or clear the filters.'
              : selectedLens
                ? 'Choose another view, or return to the entire bank view.'
              : isBusinessObjects
                ? 'Use New item to add the first governed business object.'
                : 'Use New item to add the first governed object of this kind.'
          "
        >
          <Btn v-if="hasBrowseFilters" size="sm" @click="clearFilters">Clear filters</Btn>
          <Btn v-if="selectedLens" size="sm" @click="resetLens">Show entire bank</Btn>
        </Empty>

        <Panel v-else flush>
          <table class="library-table landscape-object-table">
            <caption>{{ pluralLabel }}</caption>
            <thead>
              <tr>
                <th scope="col">{{ singularLabel }}</th>
                <th v-if="isBusinessObjects" scope="col">Object Kind</th>
                <th scope="col">Code</th>
                <th scope="col">Object Type</th>
                <th scope="col">Business version</th>
                <th scope="col">Object state</th>
                <th scope="col">Change status</th>
                <th scope="col">Classifications</th>
                <th v-if="selectedLens" scope="col">Applies through</th>
                <th scope="col">Updated</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="node in visibleNodes" :key="node.name">
                <td :data-label="singularLabel">
                  <RouterLink
                    :to="{ name: 'object.overview', params: { node: node.name } }"
                    class="library-table__primary"
                  >
                    {{ node.display_name || node.name }}
                  </RouterLink>
                </td>
                <td v-if="isBusinessObjects" data-label="Object Kind">{{ node.kind_name || node.object_kind }}</td>
                <td data-label="Code" class="landscape-code">{{ node.name }}</td>
                <td data-label="Object Type">{{ node.type_name || typeLabelByName(node.object_type) }}</td>
                <td data-label="Business version" class="tnum">
                  {{ node.business_version ?? '—' }}
                </td>
                <td data-label="Object state">
                  <Chip :tone="objectState(node).tone">{{ objectState(node).label }}</Chip>
                </td>
                <td data-label="Change status">
                  <Chip :tone="changeState(node).tone">{{ changeState(node).label }}</Chip>
                </td>
                <td data-label="Classifications">
                  <span v-if="node.classifications?.length" class="landscape-provenance">
                    <Chip v-for="item in node.classifications.slice(0, 2)" :key="`${item.scheme}-${item.name}`">
                      {{ classificationLabel(item) }}
                    </Chip>
                    <small v-if="node.classifications.length > 2">+{{ node.classifications.length - 2 }}</small>
                  </span>
                  <span v-else class="landscape-provenance__empty">None</span>
                </td>
                <td v-if="selectedLens" data-label="Applies through">
                  <span v-if="matchedAudiences(node).length" class="landscape-provenance">
                    <Chip
                      v-for="audienceItem in matchedAudiences(node).slice(0, 2)"
                      :key="audienceItem.name"
                    >
                      {{ audienceItem.label }}
                    </Chip>
                    <small v-if="matchedAudiences(node).length > 2">
                      +{{ matchedAudiences(node).length - 2 }}
                    </small>
                  </span>
                  <span v-else class="landscape-provenance__empty">Not reported</span>
                </td>
                <td data-label="Updated" class="tnum">{{ updateDate(node) }}</td>
              </tr>
            </tbody>
          </table>
        </Panel>
        <div v-if="nextCursor || loadMoreError" class="landscape-pagination">
          <p v-if="loadMoreError" role="alert">{{ loadMoreError }}</p>
          <Btn v-if="nextCursor" size="sm" :disabled="loadingMore" @click="loadMore">
            {{ loadingMore ? 'Loading…' : 'Load more' }}
          </Btn>
        </div>
      </template>
    </template>

    <template v-else>
      <div class="landscape-metrics" aria-label="Landscape summary">
        <article class="metric-card">
          <span class="metric-card__label">Object kinds</span>
          <strong>{{ objectKinds.length }}</strong>
          <span>in this view</span>
        </article>
        <article class="metric-card">
          <span class="metric-card__label">Governed objects</span>
          <strong>{{ summary.object_count }}</strong>
          <span>across the landscape</span>
        </article>
        <article class="metric-card">
          <span class="metric-card__label">In progress</span>
          <strong>{{ inProgressCount }}</strong>
          <span>with draft changes</span>
        </article>
        <article class="metric-card">
          <span class="metric-card__label">Awaiting release</span>
          <strong>{{ awaitingReleaseCount }}</strong>
          <span>approved or scheduled</span>
        </article>
      </div>

      <Empty
        v-if="!objectKinds.length"
        :title="
          activeLens.id === ENTIRE_BANK_LENS_ID
            ? 'No object kinds are available yet'
            : `No object kinds are included in ${activeLens.label}`
        "
        :hint="
          activeLens.id === ENTIRE_BANK_LENS_ID
            ? 'Enable a supported object kind and publish an Object Type to establish the landscape.'
            : 'Choose another view, or return to the entire bank view.'
        "
      >
        <Btn v-if="activeLens.id !== ENTIRE_BANK_LENS_ID" size="sm" @click="resetLens">
          Show entire bank
        </Btn>
      </Empty>

      <template v-else>
        <ConnectedModel
          :areas="objectKinds"
          :paths="snapshot?.paths ?? []"
        />

        <section class="landscape-section" aria-labelledby="areas-heading">
          <div class="landscape-section__head">
            <div>
              <p class="eyebrow">Configured model</p>
              <h2 id="areas-heading">Business objects by kind</h2>
            </div>
            <p>Open an object kind to find its governed objects and Object Types.</p>
          </div>

          <div class="area-grid">
            <RouterLink
              v-for="(objectKind, index) in objectKinds"
              :key="objectKind.name"
              :to="{ name: 'landscape.kind', params: { kind: objectKind.name } }"
              class="area-card"
            >
              <span class="area-card__mark" :class="`area-card__mark--${(index % 4) + 1}`" aria-hidden="true">
                {{ objectKind.label.slice(0, 1) }}
              </span>
              <div class="area-card__body">
                <h3>{{ pluralizeLabel(objectKind.label) }}</h3>
                <p>{{ objectKind.description }}</p>
                <div class="area-card__meta">
                  <span>{{ plural(objectKind.objectCount, 'object') }}</span>
                  <span>{{ plural(objectKind.templateCount, 'Object Type') }}</span>
                  <Chip v-if="objectKind.attentionCount" tone="draft">
                    {{ objectKind.attentionCount }} to review
                  </Chip>
                </div>
              </div>
              <svg class="area-card__arrow" viewBox="0 0 20 20" aria-hidden="true">
                <path d="m7 4 6 6-6 6" />
              </svg>
            </RouterLink>
          </div>
        </section>

        <Panel
          title="Work needing attention"
          note="Draft, approved, scheduled, and incomplete objects in the selected view."
          flush
        >
          <Empty
            v-if="!attentionNodes.length"
            title="Nothing needs attention"
            hint="Every object in this view is current."
          />
          <table v-else class="library-table landscape-attention-table">
            <caption>Work needing attention</caption>
            <thead>
              <tr>
                <th scope="col">Object</th>
                <th scope="col">Object kind</th>
                <th scope="col">Object state</th>
                <th scope="col">Change status</th>
                <th scope="col">Classifications</th>
                <th v-if="selectedLens" scope="col">Applies through</th>
                <th scope="col">Updated</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="node in attentionNodes" :key="node.name">
                <td data-label="Object">
                  <RouterLink
                    :to="{ name: 'object.overview', params: { node: node.name } }"
                    class="library-table__primary"
                  >
                    {{ node.display_name || node.name }}
                  </RouterLink>
                  <span class="library-table__secondary">{{ node.name }}</span>
                </td>
                <td data-label="Object kind">{{ node.object_kind }}</td>
                <td data-label="Object state">
                  <Chip :tone="objectState(node).tone">{{ objectState(node).label }}</Chip>
                </td>
                <td data-label="Change status">
                  <Chip :tone="changeState(node).tone">{{ changeState(node).label }}</Chip>
                </td>
                <td data-label="Classifications">
                  <span v-if="node.classifications?.length" class="landscape-provenance">
                    <Chip v-for="item in node.classifications.slice(0, 2)" :key="`${item.scheme}-${item.name}`">
                      {{ classificationLabel(item) }}
                    </Chip>
                    <small v-if="node.classifications.length > 2">+{{ node.classifications.length - 2 }}</small>
                  </span>
                  <span v-else class="landscape-provenance__empty">None</span>
                </td>
                <td v-if="selectedLens" data-label="Applies through">
                  <span v-if="matchedAudiences(node).length" class="landscape-provenance">
                    <Chip
                      v-for="audienceItem in matchedAudiences(node).slice(0, 2)"
                      :key="audienceItem.name"
                    >
                      {{ audienceItem.label }}
                    </Chip>
                    <small v-if="matchedAudiences(node).length > 2">
                      +{{ matchedAudiences(node).length - 2 }}
                    </small>
                  </span>
                  <span v-else class="landscape-provenance__empty">Not reported</span>
                </td>
                <td data-label="Updated" class="tnum">{{ updateDate(node) }}</td>
              </tr>
            </tbody>
          </table>
        </Panel>
      </template>
    </template>
  </section>
</template>

<style scoped>
.landscape {
  display: flex;
  flex-direction: column;
  gap: 24px;
  min-width: 0;
}

.landscape__head {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 28px;
}

.landscape__heading {
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
}

.landscape__heading h1 {
  font-size: clamp(25px, 3vw, 32px);
  letter-spacing: -0.025em;
}

.landscape__intro {
  max-width: 72ch;
  color: var(--ink-soft);
  font-size: 13.5px;
}

.landscape__back {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  width: fit-content;
  color: var(--ink-soft);
  font-size: 11.5px;
  font-weight: 600;
  text-decoration: none;
}

.landscape__back:hover { color: var(--accent-strong); }

.landscape__back svg {
  width: 14px;
  fill: none;
  stroke: currentColor;
  stroke-linecap: round;
  stroke-linejoin: round;
  stroke-width: 1.7;
}

.landscape__context {
  display: flex;
  flex: none;
  flex-direction: column;
  align-items: flex-end;
  gap: 5px;
  color: var(--ink-faint);
  font-size: 11.5px;
}

.landscape__count { font-variant-numeric: tabular-nums; }
.landscape__lens strong { color: var(--ink-soft); font-weight: 600; }

.landscape__traits {
  display: inline-flex;
  max-width: 44ch;
  align-items: center;
  gap: 6px;
  text-align: right;
}

.landscape__traits span {
  padding: 1px 5px;
  border: 1px solid var(--accent-soft);
  border-radius: var(--radius-sm);
  background: var(--accent-wash);
  color: var(--accent-strong);
  font-family: var(--font-mono);
  font-size: 9px;
  font-weight: 700;
}

.landscape-provenance {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px;
}

.landscape-provenance small,
.landscape-provenance__empty {
  color: var(--ink-faint);
  font-size: 10.5px;
}

.landscape-metrics {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 12px;
}

.metric-card {
  display: flex;
  min-height: 124px;
  flex-direction: column;
  justify-content: flex-end;
  padding: 17px;
  border: 1px solid var(--rule);
  border-radius: var(--radius-lg);
  background: var(--surface);
  box-shadow: var(--shadow-sm);
}

.metric-card__label {
  margin-bottom: auto;
  color: var(--ink-soft);
  font-size: 11.5px;
  font-weight: 600;
}

.metric-card strong {
  font-size: 27px;
  font-variant-numeric: tabular-nums;
  line-height: 1.1;
}

.metric-card > span:last-child {
  margin-top: 3px;
  color: var(--ink-faint);
  font-size: 10.5px;
}

.landscape-section {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.landscape-section__head {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 24px;
}

.landscape-section__head h2 { margin-top: 3px; font-size: 18px; }
.landscape-section__head > p { color: var(--ink-faint); font-size: 11.5px; }

.area-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 14px;
}

.area-card {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  align-items: start;
  gap: 14px;
  min-height: 176px;
  padding: 19px;
  border: 1px solid var(--rule);
  border-radius: 12px;
  background: var(--surface);
  color: var(--ink);
  box-shadow: var(--shadow-sm);
  text-decoration: none;
  transition:
    transform var(--duration) var(--ease),
    border-color var(--duration) var(--ease),
    box-shadow var(--duration) var(--ease);
}

.area-card:hover {
  transform: translateY(-2px);
  border-color: var(--accent-soft);
  box-shadow: var(--shadow);
}

.area-card__mark {
  display: grid;
  place-items: center;
  width: 42px;
  height: 42px;
  border-radius: 11px;
  background: var(--accent-wash);
  color: var(--accent-strong);
  font-size: 16px;
  font-weight: 700;
}

.area-card__mark--2 { background: var(--warm-wash); color: var(--warm); }
.area-card__mark--3 { background: var(--layer-type-wash); color: var(--layer-kind); }
.area-card__mark--4 { background: var(--allow-wash); color: var(--allow); }

.area-card__body { min-width: 0; }
.area-card__body h3 { font-size: 15px; line-height: 1.25; }
.area-card__body > p {
  display: -webkit-box;
  min-height: 38px;
  margin-top: 7px;
  overflow: hidden;
  color: var(--ink-soft);
  font-size: 11.5px;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
}

.area-card__meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px 10px;
  margin-top: 14px;
  color: var(--ink-faint);
  font-size: 10.5px;
}

.area-card__arrow {
  width: 17px;
  margin-top: 11px;
  fill: none;
  stroke: var(--ink-faint);
  stroke-linecap: round;
  stroke-linejoin: round;
  stroke-width: 1.6;
}

.metric-card--loading,
.area-card--loading {
  background: linear-gradient(90deg, var(--surface-sunk), var(--surface), var(--surface-sunk));
  background-size: 200% 100%;
  animation: landscape-shimmer 1.2s linear infinite;
}

@keyframes landscape-shimmer { to { background-position: -200% 0; } }

.landscape-error {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 13px 14px;
  border: 1px solid var(--block-rule);
  border-radius: var(--radius);
  background: var(--block-wash);
  color: var(--block);
  font-size: 12.5px;
}

.landscape-error strong { display: block; }
.landscape-error p { margin-top: 2px; }
.landscape-state { padding: 44px 20px; color: var(--ink-soft); font-size: 13px; text-align: center; }

.landscape-filters {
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

.landscape-search {
  display: flex;
  align-items: center;
  min-width: 240px;
  min-height: 40px;
  flex: 1;
  padding: 0 11px;
  border: 1px solid var(--rule-strong);
  border-radius: var(--radius);
  background: var(--ground);
}

.landscape-search:focus-within {
  border-color: var(--focus);
  box-shadow: 0 0 0 2px color-mix(in srgb, var(--focus) 15%, transparent);
}

.landscape-search svg {
  width: 17px;
  fill: none;
  stroke: var(--ink-faint);
  stroke-linecap: round;
  stroke-width: 1.7;
}

.landscape-search input {
  min-width: 0;
  align-self: stretch;
  flex: 1;
  padding: 0 8px;
  border: 0;
  outline: 0;
  background: transparent;
  font-size: 12.5px;
}

.landscape-filter-type { min-width: 180px; }
.landscape-filter-clear {
  min-height: 36px;
  padding: 5px 10px;
  border: 1px solid transparent;
  border-radius: var(--radius);
  background: transparent;
  color: var(--ink-soft);
  font-size: 12px;
  font-weight: 600;
}
.landscape-filter-clear:hover { background: var(--surface-hover); color: var(--ink); }

.landscape-code {
  overflow-wrap: anywhere;
  font-family: var(--font-mono);
  font-size: 11px;
}

.landscape-pagination {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 12px;
}

.landscape-pagination p {
  color: var(--block);
  font-size: 12px;
}

.landscape-link-button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 38px;
  padding: 7px 13px;
  border: 1px solid var(--rule-strong);
  border-radius: var(--radius);
  background: var(--surface);
  color: var(--ink);
  font-size: 13px;
  font-weight: 500;
  text-decoration: none;
}

@media (max-width: 1100px) {
  .landscape-metrics { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .area-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }

  .landscape-object-table,
  .landscape-object-table tbody,
  .landscape-object-table tr,
  .landscape-object-table td,
  .landscape-attention-table,
  .landscape-attention-table tbody,
  .landscape-attention-table tr,
  .landscape-attention-table td {
    display: block;
    width: 100%;
  }

  .landscape-object-table thead,
  .landscape-attention-table thead {
    position: absolute;
    width: 1px;
    height: 1px;
    margin: -1px;
    overflow: hidden;
    clip: rect(0, 0, 0, 0);
  }

  .landscape-object-table tbody tr,
  .landscape-attention-table tbody tr {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 12px 16px;
    padding: 14px;
    border-bottom: 1px solid var(--rule);
  }

  .landscape-object-table tbody tr:last-child,
  .landscape-attention-table tbody tr:last-child { border-bottom: 0; }
  .landscape-object-table tbody td,
  .landscape-attention-table tbody td { min-width: 0; padding: 0; border: 0; }
  .landscape-object-table tbody td::before,
  .landscape-attention-table tbody td::before {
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

@media (max-width: 680px) {
  .landscape__head { align-items: flex-start; flex-direction: column; gap: 10px; }
  .landscape__context { align-items: flex-start; }
  .landscape__traits { text-align: left; }
  .landscape-section__head { align-items: flex-start; flex-direction: column; gap: 5px; }
  .landscape-metrics { grid-template-columns: minmax(0, 1fr); }
  .metric-card { min-height: 104px; }
  .area-grid { grid-template-columns: minmax(0, 1fr); }
  .area-card { min-height: 150px; padding: 16px; }
  .landscape-filters { align-items: stretch; }
  .landscape-search { flex-basis: 100%; }
  .landscape-filter-type { flex: 1; }
  .landscape-error { align-items: flex-start; flex-direction: column; }
}

@media (max-width: 420px) {
  .landscape-object-table tbody tr,
  .landscape-attention-table tbody tr { grid-template-columns: minmax(0, 1fr); }
}

@media (pointer: coarse) {
  .landscape-filter-clear,
  .landscape-link-button { min-height: 44px; }
}

@media (prefers-reduced-motion: reduce) {
  .area-card:hover { transform: none; }
  .metric-card--loading,
  .area-card--loading { animation: none; }
}
</style>
