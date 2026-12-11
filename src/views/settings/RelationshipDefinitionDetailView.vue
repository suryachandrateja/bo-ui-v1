<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { RouterLink } from 'vue-router'

import Btn from '../../components/ui/Btn.vue'
import Chip from '../../components/ui/Chip.vue'
import ChoiceSelect from '../../components/ui/ChoiceSelect.vue'
import Empty from '../../components/ui/Empty.vue'
import Panel from '../../components/ui/Panel.vue'
import * as api from '../../lib/api'

type DefinitionChoice = 'published' | 'draft'

const props = defineProps<{ linkDefinition: string }>()
const loading = ref(true)
const switching = ref(false)
const error = ref('')
const view = ref<api.LinkDefinitionAggregate | null>(null)
const selectedDefinition = ref<DefinitionChoice>('published')
let loadSequence = 0

const typeLabels: Record<string, string> = {
  Data: 'Short text',
  'Small Text': 'Text',
  'Long Text': 'Long text',
  Int: 'Whole number',
  Float: 'Number',
  Currency: 'Currency',
  Check: 'Yes or no',
  Date: 'Date',
  Datetime: 'Date and time',
  Select: 'Choice list',
  Link: 'Linked record',
  User: 'User',
  JSON: 'Structured data',
}

const hasPublished = computed(() => Boolean(view.value?.available_revisions?.published))
const hasDraft = computed(() => Boolean(view.value?.available_revisions?.draft))
const definitionOptions = computed(() => {
  const options: Array<{ value: DefinitionChoice; label: string }> = []
  const published = view.value?.available_revisions?.published
  const draft = view.value?.available_revisions?.draft
  if (published) {
    options.push({
      value: 'published',
      label: `Published · revision ${published.revision_number}`,
    })
  }
  if (draft) {
    options.push({ value: 'draft', label: `Draft changes · revision ${draft.revision_number}` })
  }
  return options
})
const selectedRevision = computed(() => view.value?.selected_revision ?? null)
const sortedFields = computed(() =>
  [...(view.value?.fields ?? [])].sort(
    (left, right) =>
      (left.display_order ?? Number.MAX_SAFE_INTEGER) -
        (right.display_order ?? Number.MAX_SAFE_INTEGER) ||
      fieldLabel(left).localeCompare(fieldLabel(right)),
  ),
)
const definitionContext = computed(() => {
  if (selectedDefinition.value === 'draft') {
    return hasPublished.value
      ? 'You are inspecting unpublished changes. Existing connections continue to use the Published definition until this Draft is published.'
      : 'You are inspecting the first Draft. It is not available for creating connections until it is published.'
  }
  return hasDraft.value
    ? 'This is the relationship contract currently in force. Draft changes are available for review.'
    : 'This is the relationship contract currently in force.'
})

onMounted(load)
watch(() => props.linkDefinition, load)

async function load() {
  const sequence = ++loadSequence
  loading.value = true
  error.value = ''
  view.value = null
  try {
    const result = await api.getLinkDefinition(props.linkDefinition, 'current')
    if (sequence !== loadSequence) return
    apply(result)
  } catch (caught) {
    if (sequence !== loadSequence) return
    error.value =
      caught instanceof Error
        ? caught.message
        : 'This Relationship Definition could not be loaded.'
  } finally {
    if (sequence === loadSequence) loading.value = false
  }
}

async function requestDefinition(value: string) {
  if (value !== 'published' && value !== 'draft') return
  if (value === selectedDefinition.value || !view.value) return
  switching.value = true
  error.value = ''
  try {
    apply(await api.getLinkDefinition(props.linkDefinition, value))
  } catch (caught) {
    error.value =
      caught instanceof Error
        ? caught.message
        : `The ${value} Relationship Definition could not be loaded.`
  } finally {
    switching.value = false
  }
}

function apply(result: api.LinkDefinitionAggregate) {
  view.value = result
  selectedDefinition.value = result.selected_definition
}

function isEnabled(value: boolean | number | undefined | null) {
  return value !== false && value !== 0
}

function formatDate(value?: string | null) {
  if (!value) return 'Not recorded'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date)
}

function endpointTitle(endpoint: api.LinkDefinitionEligibility) {
  if (endpoint.types.length === 1) return endpoint.types[0]
  if (endpoint.kinds.length === 1 && !endpoint.types.length) return endpoint.kinds[0]
  if (endpoint.types.length) return `${endpoint.types.length} eligible Object Types`
  if (endpoint.kinds.length) return `${endpoint.kinds.length} eligible Object Kinds`
  return 'Any business object'
}

function endpointSummary(endpoint: api.LinkDefinitionEligibility) {
  if (endpoint.unrestricted) return 'No Kind or Type restriction'
  const parts: string[] = []
  if (endpoint.kinds.length) parts.push(`${endpoint.kinds.length} ${endpoint.kinds.length === 1 ? 'Kind' : 'Kinds'}`)
  if (endpoint.types.length) parts.push(`${endpoint.types.length} ${endpoint.types.length === 1 ? 'Type' : 'Types'}`)
  return parts.join(' · ') || 'No restriction recorded'
}

function cardinalityLabel(preset?: string | null) {
  const labels: Record<string, string> = {
    '1:1': 'One to one',
    '1:N': 'One source to many targets',
    'N:1': 'Many sources to one target',
    'N:N': 'Many to many',
  }
  return preset ? labels[preset] || preset : 'Custom bounds'
}

function boundWindow(minimum: number, maximum: number | null, noun: string) {
  const counted = (value: number) => `${value} ${value === 1 ? noun : `${noun}s`}`
  if (minimum === 0 && maximum == null) return `Any number of ${noun}s`
  if (minimum === maximum) return `Exactly ${counted(minimum)}`
  if (maximum == null) return `At least ${counted(minimum)}`
  if (minimum === 0) return `At most ${counted(maximum)}`
  return `${minimum}–${maximum} ${noun}s`
}

function fieldLabel(field: api.LinkDefinitionField) {
  return field.friendly_name || field.label || field.field_key
}

function dataTypeLabel(value: string) {
  return typeLabels[value] || value || 'Not specified'
}

function fieldOptions(field: api.LinkDefinitionField) {
  if (Array.isArray(field.options)) return field.options.filter(Boolean).join(', ')
  if (typeof field.options !== 'string') return ''
  return field.options
    .split(/\r?\n|,/)
    .map((option) => option.trim())
    .filter(Boolean)
    .join(', ')
}
</script>

<template>
  <section
    class="relationship-detail"
    aria-labelledby="relationship-definition-heading"
    :aria-busy="loading || switching"
  >
    <nav class="breadcrumb" aria-label="Breadcrumb">
      <RouterLink :to="{ name: 'templates' }">Design</RouterLink><span aria-hidden="true">/</span>
      <RouterLink :to="{ name: 'templates.connections' }">Relationship Definitions</RouterLink>
      <span aria-hidden="true">/</span>
      <span aria-current="page">{{ view?.link_name || linkDefinition }}</span>
    </nav>

    <header class="relationship-detail__head">
      <div class="relationship-detail__identity">
        <p class="eyebrow">Relationship Definition · Read-only catalog record</p>
        <h1 id="relationship-definition-heading">{{ view?.link_name || linkDefinition }}</h1>
        <p>This record defines which business objects may connect and the rules that govern that connection.</p>
      </div>
      <div v-if="view" class="relationship-detail__controls">
        <label v-if="definitionOptions.length > 1" class="definition-picker" for="relationship-definition-picker">
          <span>Definition shown</span>
          <ChoiceSelect
            :key="`${selectedDefinition}-${selectedRevision?.name || 'unversioned'}`"
            id="relationship-definition-picker"
            :model-value="selectedDefinition"
            :options="definitionOptions"
            :allow-empty="false"
            :disabled="switching"
            compact
            @update:model-value="requestDefinition"
          />
        </label>
        <div class="relationship-detail__status">
          <Chip :tone="selectedDefinition === 'draft' ? 'draft' : 'published'">
            {{ selectedDefinition === 'draft' ? 'Draft changes' : 'Published' }}
          </Chip>
          <Chip v-if="!isEnabled(view.enabled)" tone="neutral">Inactive</Chip>
        </div>
      </div>
    </header>

    <div v-if="error" class="relationship-detail__error" role="alert">
      <span>{{ error }}</span><Btn v-if="!view" size="sm" @click="load">Try again</Btn>
    </div>
    <p v-if="switching" class="relationship-detail__switching" role="status">
      Loading the selected definition…
    </p>

    <Panel v-if="loading && !view" title="Relationship Definition catalog record">
      <p class="relationship-detail__state" role="status">Loading relationship contract…</p>
    </Panel>

    <template v-else-if="view">
      <p
        class="definition-context"
        :class="{ 'definition-context--draft': selectedDefinition === 'draft' }"
      >
        <strong>{{ selectedDefinition === 'draft' ? 'Draft changes' : 'Published definition' }}</strong>
        {{ definitionContext }}
      </p>

      <Panel
        title="Definition summary"
        note="Identity, lifecycle, and revision information for the definition shown."
      >
        <dl class="summary-grid">
          <div><dt>Relationship code</dt><dd><code>{{ view.link_code }}</code></dd></div>
          <div>
            <dt>Lifecycle</dt>
            <dd>{{ selectedDefinition === 'draft' ? 'Draft' : 'Published' }}</dd>
          </div>
          <div>
            <dt>Definition revision</dt>
            <dd class="tnum">Revision {{ selectedRevision?.revision_number }}</dd>
          </div>
          <div><dt>Availability</dt><dd>{{ isEnabled(view.enabled) ? 'Enabled' : 'Inactive' }}</dd></div>
          <div><dt>Cardinality</dt><dd>{{ cardinalityLabel(view.preset) }}</dd></div>
          <div><dt>Relationship fields</dt><dd class="tnum">{{ sortedFields.length }}</dd></div>
          <div><dt>Last updated</dt><dd>{{ formatDate(selectedRevision?.modified || view.audit.updated_at) }}</dd></div>
          <div><dt>Updated by</dt><dd>{{ selectedRevision?.modified_by || view.audit.updated_by || 'Not recorded' }}</dd></div>
        </dl>
      </Panel>

      <Panel
        title="Canonical relationship"
        note="The connection is stored once from source to target; reverse wording is another view of the same connection."
      >
        <div class="relationship-map" aria-label="Canonical relationship direction">
          <div class="relationship-map__endpoint">
            <span>Source</span>
            <strong>{{ endpointTitle(view.source) }}</strong>
            <small>{{ endpointSummary(view.source) }}</small>
          </div>
          <div class="relationship-map__connector">
            <span>{{ view.forward_label }}</span>
            <svg viewBox="0 0 120 12" preserveAspectRatio="none" aria-hidden="true">
              <path d="M1 6h116m-7-5 8 5-8 5" />
            </svg>
            <small>{{ view.inverse_label }} in reverse</small>
          </div>
          <div class="relationship-map__endpoint">
            <span>Target</span>
            <strong>{{ endpointTitle(view.target) }}</strong>
            <small>{{ endpointSummary(view.target) }}</small>
          </div>
        </div>
      </Panel>

      <Panel
        title="Eligible endpoints"
        note="The widest Object Kind and Object Type scope allowed at each end of this relationship."
      >
        <div class="endpoint-grid">
          <section class="endpoint-card" aria-labelledby="source-eligibility-heading">
            <header>
              <p>Source</p>
              <h3 id="source-eligibility-heading">Where the connection starts</h3>
            </header>
            <div class="endpoint-card__scope">
              <strong>Object Kinds</strong>
              <div v-if="view.source.kinds.length" class="tag-list">
                <Chip v-for="kind in view.source.kinds" :key="kind" tone="kind">{{ kind }}</Chip>
              </div>
              <p v-else>Any Object Kind</p>
            </div>
            <div class="endpoint-card__scope">
              <strong>Object Types</strong>
              <div v-if="view.source.types.length" class="tag-list">
                <Chip v-for="type in view.source.types" :key="type" tone="neutral">{{ type }}</Chip>
              </div>
              <p v-else>Any type permitted by the Object Kind scope</p>
            </div>
          </section>

          <section class="endpoint-card" aria-labelledby="target-eligibility-heading">
            <header>
              <p>Target</p>
              <h3 id="target-eligibility-heading">Where the connection points</h3>
            </header>
            <div class="endpoint-card__scope">
              <strong>Object Kinds</strong>
              <div v-if="view.target.kinds.length" class="tag-list">
                <Chip v-for="kind in view.target.kinds" :key="kind" tone="kind">{{ kind }}</Chip>
              </div>
              <p v-else>Any Object Kind</p>
            </div>
            <div class="endpoint-card__scope">
              <strong>Object Types</strong>
              <div v-if="view.target.types.length" class="tag-list">
                <Chip v-for="type in view.target.types" :key="type" tone="neutral">{{ type }}</Chip>
              </div>
              <p v-else>Any type permitted by the Object Kind scope</p>
            </div>
          </section>
        </div>
      </Panel>

      <Panel
        title="Connection limits"
        note="Minimums express required connections; maximums limit how many connections each object may hold."
      >
        <div class="bounds-grid">
          <article>
            <p>For each source object</p>
            <strong>{{ boundWindow(view.bounds.source_min, view.bounds.source_max, 'target') }}</strong>
            <dl>
              <div><dt>Minimum</dt><dd>{{ view.bounds.source_min }}</dd></div>
              <div><dt>Maximum</dt><dd>{{ view.bounds.source_max ?? 'Unbounded' }}</dd></div>
            </dl>
          </article>
          <article>
            <p>For each target object</p>
            <strong>{{ boundWindow(view.bounds.target_min, view.bounds.target_max, 'source') }}</strong>
            <dl>
              <div><dt>Minimum</dt><dd>{{ view.bounds.target_min }}</dd></div>
              <div><dt>Maximum</dt><dd>{{ view.bounds.target_max ?? 'Unbounded' }}</dd></div>
            </dl>
          </article>
        </div>
      </Panel>

      <Panel
        title="Version behavior"
        note="How this relationship responds when a connected object's approved revision changes."
      >
        <dl class="policy-grid">
          <div>
            <dt>Behavior</dt>
            <dd>{{ view.versioning.behavior }}</dd>
            <small>
              {{ view.versioning.behavior === 'Reference'
                ? 'The connection follows object identity without pinning an exact approved revision.'
                : 'The dependent object records the exact approved revision it uses.' }}
            </small>
          </div>
          <div>
            <dt>Dependent endpoint</dt>
            <dd>{{ view.versioning.dependent_endpoint || 'Not applicable' }}</dd>
            <small>Only versioned dependencies declare which side owns the pinned revision.</small>
          </div>
          <div>
            <dt>Default adoption</dt>
            <dd>{{ view.versioning.adoption_policy }}</dd>
            <small>Provider updates are reviewed before the dependent object adopts them.</small>
          </div>
          <div>
            <dt>Governed cascade</dt>
            <dd>{{ isEnabled(view.versioning.cascade_allowed) ? 'Allowed' : 'Not allowed' }}</dd>
            <small>
              {{ isEnabled(view.versioning.cascade_allowed)
                ? 'Dependent revisions may be prepared together in a reviewed change set.'
                : 'Dependent revisions must be prepared and adopted explicitly.' }}
            </small>
          </div>
        </dl>
      </Panel>

      <Panel
        title="Relationship metadata"
        note="Additional information captured on each stored connection, beyond its endpoints and validity dates."
        flush
      >
        <Empty
          v-if="!sortedFields.length"
          title="No relationship metadata fields"
          hint="Connections store their endpoints and validity, but this definition adds no business metadata."
        />
        <table v-else class="metadata-table">
          <caption>Metadata fields defined for this relationship</caption>
          <thead>
            <tr>
              <th scope="col">Field</th>
              <th scope="col">Data type</th>
              <th scope="col">Allowed values</th>
              <th scope="col">Guidance</th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="field in sortedFields"
              :key="field.field_id || field.field_key"
              :class="{ 'metadata-table__inactive': !isEnabled(field.enabled) }"
            >
              <td data-label="Field">
                <strong>{{ fieldLabel(field) }}</strong>
                <span v-if="!isEnabled(field.enabled)" class="field-inactive">Inactive</span>
              </td>
              <td data-label="Data type">{{ dataTypeLabel(field.data_type) }}</td>
              <td data-label="Allowed values">{{ fieldOptions(field) || 'Not constrained' }}</td>
              <td data-label="Guidance">{{ field.instructions || 'No guidance provided.' }}</td>
            </tr>
          </tbody>
        </table>
      </Panel>

      <Panel title="Publication audit" note="Who created, updated, and published this governed definition.">
        <dl class="summary-grid summary-grid--audit">
          <div><dt>Created</dt><dd>{{ formatDate(view.audit.created_at) }}</dd></div>
          <div><dt>Created by</dt><dd>{{ view.audit.created_by || 'Not recorded' }}</dd></div>
          <div><dt>Last published</dt><dd>{{ formatDate(view.audit.last_published_at) }}</dd></div>
          <div><dt>Published by</dt><dd>{{ view.audit.last_published_by || 'Not recorded' }}</dd></div>
        </dl>
      </Panel>

      <details class="technical-details">
        <summary>
          <span>Technical details</span>
          <small>Record identifiers, materialized storage, and revision integrity</small>
        </summary>
        <div class="technical-details__body">
          <dl class="technical-summary">
            <div><dt>Relationship Definition record</dt><dd><code>{{ view.link_definition }}</code></dd></div>
            <div><dt>Relationship code</dt><dd><code>{{ view.link_code }}</code></dd></div>
            <div><dt>Selected revision</dt><dd><code>{{ selectedRevision?.name || 'Not recorded' }}</code></dd></div>
            <div><dt>Published revision</dt><dd><code>{{ view.published_revision || 'Not set' }}</code></dd></div>
            <div><dt>Draft revision</dt><dd><code>{{ view.draft_revision || 'Not set' }}</code></dd></div>
            <div><dt>Generated connection document</dt><dd><code>{{ view.generated_doctype || 'Not materialized' }}</code></dd></div>
            <div><dt>Definition checksum</dt><dd><code>{{ selectedRevision?.definition_checksum || 'Not recorded' }}</code></dd></div>
            <div><dt>Frozen by stored connection</dt><dd>{{ isEnabled(selectedRevision?.is_frozen) ? 'Yes' : 'No' }}</dd></div>
          </dl>
          <section v-if="sortedFields.length" class="technical-structure" aria-labelledby="relationship-storage-map-heading">
            <h3 id="relationship-storage-map-heading">Relationship field storage map</h3>
            <dl>
              <div v-for="field in sortedFields" :key="`technical-${field.field_id || field.field_key}`">
                <dt>{{ fieldLabel(field) }}</dt>
                <dd>
                  <code>{{ field.field_key }}</code>
                  <span v-if="field.field_id">Field ID <code>{{ field.field_id }}</code></span>
                </dd>
              </div>
            </dl>
          </section>
        </div>
      </details>
    </template>

    <Panel v-else-if="!error" title="Relationship Definition catalog record">
      <Empty
        title="Relationship Definition not available"
        hint="Return to Relationship Definitions and choose another record."
      />
    </Panel>
  </section>
</template>

<style scoped>
.relationship-detail { display: flex; min-width: 0; flex-direction: column; gap: 18px; }
.breadcrumb { display: flex; flex-wrap: wrap; gap: 6px; color: var(--ink-faint); font-size: 11.5px; }
.breadcrumb > * { min-width: 0; overflow-wrap: anywhere; }
.breadcrumb a { color: var(--accent-strong); font-weight: 600; text-decoration: none; }
.breadcrumb a:hover { text-decoration: underline; }
.relationship-detail__head { display: flex; align-items: flex-end; justify-content: space-between; gap: 24px; }
.relationship-detail__identity { min-width: 0; }
.relationship-detail__head h1 { margin-top: 4px; font-size: 27px; letter-spacing: -.02em; overflow-wrap: anywhere; }
.relationship-detail__identity > p:last-child { max-width: 70ch; margin-top: 5px; color: var(--ink-soft); font-size: 12.5px; }
.relationship-detail__controls { display: flex; flex: none; align-items: flex-end; gap: 12px; }
.definition-picker { display: flex; width: 228px; min-width: 0; flex-direction: column; gap: 5px; color: var(--ink-soft); font-size: 10.5px; font-weight: 600; }
.relationship-detail__status { display: flex; min-height: 36px; flex-wrap: wrap; align-items: center; justify-content: flex-end; gap: 8px; }
.relationship-detail__state, .relationship-detail__switching { color: var(--ink-soft); font-size: 12.5px; }
.relationship-detail__switching { padding: 8px 11px; border: 1px solid var(--rule); border-radius: var(--radius); background: var(--surface-sunk); }
.relationship-detail__error { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 10px 12px; border: 1px solid var(--block-rule); border-radius: var(--radius); background: var(--block-wash); color: var(--block); font-size: 12px; }

.definition-context { padding: 11px 13px; border: 1px solid var(--allow-rule); border-radius: var(--radius); background: var(--allow-wash); color: var(--ink-soft); font-size: 12px; }
.definition-context strong { margin-right: 5px; color: var(--allow); }
.definition-context--draft { border-color: var(--rule-strong); background: var(--state-draft-wash); }
.definition-context--draft strong { color: var(--state-draft); }

.summary-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 1px; overflow: hidden; border: 1px solid var(--rule); border-radius: var(--radius); background: var(--rule); }
.summary-grid > div { min-width: 0; padding: 13px 14px; background: var(--surface); }
.summary-grid dt { color: var(--ink-faint); font-size: 10.5px; font-weight: 600; letter-spacing: .04em; text-transform: uppercase; }
.summary-grid dd { min-width: 0; margin: 5px 0 0; color: var(--ink); font-size: 12.5px; font-weight: 500; overflow-wrap: anywhere; }

.relationship-map { display: grid; grid-template-columns: minmax(0, 1fr) minmax(170px, .65fr) minmax(0, 1fr); align-items: center; gap: 20px; padding: 18px; border: 1px solid var(--rule); border-radius: var(--radius-lg); background: var(--surface-sunk); }
.relationship-map__endpoint { display: flex; min-width: 0; flex-direction: column; gap: 4px; padding: 14px; border: 1px solid var(--rule-strong); border-radius: var(--radius); background: var(--surface); }
.relationship-map__endpoint > span, .endpoint-card header p { color: var(--ink-faint); font-family: var(--font-mono); font-size: 9px; letter-spacing: .08em; text-transform: uppercase; }
.relationship-map__endpoint strong { font-size: 13px; overflow-wrap: anywhere; }
.relationship-map__endpoint small { color: var(--ink-faint); font-size: 10px; }
.relationship-map__connector { display: flex; min-width: 0; flex-direction: column; align-items: center; gap: 4px; color: var(--accent-strong); text-align: center; }
.relationship-map__connector span { font-size: 12px; font-weight: 600; overflow-wrap: anywhere; }
.relationship-map__connector svg { width: 100%; height: 12px; fill: none; stroke: var(--accent); stroke-linecap: round; stroke-linejoin: round; stroke-width: 1.2; vector-effect: non-scaling-stroke; }
.relationship-map__connector small { color: var(--ink-faint); font-size: 9.5px; }

.endpoint-grid, .bounds-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px; }
.endpoint-card, .bounds-grid article { min-width: 0; overflow: hidden; border: 1px solid var(--rule); border-radius: var(--radius-lg); }
.endpoint-card header { padding: 13px 14px; border-bottom: 1px solid var(--rule); background: var(--surface-sunk); }
.endpoint-card header h3 { margin-top: 3px; font-size: 13px; }
.endpoint-card__scope { padding: 13px 14px; }
.endpoint-card__scope + .endpoint-card__scope { border-top: 1px solid var(--rule); }
.endpoint-card__scope > strong { display: block; margin-bottom: 7px; color: var(--ink-soft); font-size: 10.5px; }
.endpoint-card__scope > p { color: var(--ink-faint); font-size: 11.5px; }
.tag-list { display: flex; min-width: 0; flex-wrap: wrap; gap: 5px; }
.tag-list :deep(.chip) { max-width: 100%; white-space: normal; overflow-wrap: anywhere; }

.bounds-grid article { padding: 15px; background: var(--surface-sunk); }
.bounds-grid article > p { color: var(--ink-faint); font-size: 10.5px; font-weight: 600; text-transform: uppercase; }
.bounds-grid article > strong { display: block; margin-top: 4px; font-size: 14px; }
.bounds-grid dl { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 1px; margin-top: 13px; background: var(--rule); }
.bounds-grid dl > div { padding: 9px 10px; background: var(--surface); }
.bounds-grid dt { color: var(--ink-faint); font-size: 9.5px; text-transform: uppercase; }
.bounds-grid dd { margin: 3px 0 0; font-size: 12px; font-weight: 600; }

.policy-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 1px; overflow: hidden; border: 1px solid var(--rule); border-radius: var(--radius); background: var(--rule); }
.policy-grid > div { min-width: 0; padding: 14px; background: var(--surface); }
.policy-grid dt { color: var(--ink-faint); font-size: 10px; font-weight: 600; letter-spacing: .04em; text-transform: uppercase; }
.policy-grid dd { margin: 5px 0 0; color: var(--ink); font-size: 12.5px; font-weight: 600; }
.policy-grid small { display: block; max-width: 60ch; margin-top: 4px; color: var(--ink-faint); font-size: 10.5px; line-height: 1.45; }

.metadata-table { width: 100%; border-collapse: collapse; table-layout: fixed; }
.metadata-table caption { position: absolute; width: 1px; height: 1px; margin: -1px; overflow: hidden; clip: rect(0, 0, 0, 0); white-space: nowrap; }
.metadata-table th { padding: 9px 12px; border-bottom: 1px solid var(--rule); color: var(--ink-faint); font-size: 9.5px; font-weight: 600; letter-spacing: .06em; text-align: left; text-transform: uppercase; }
.metadata-table th:first-child, .metadata-table td:first-child { width: 25%; padding-left: 20px; }
.metadata-table th:nth-child(2), .metadata-table td:nth-child(2) { width: 17%; }
.metadata-table th:nth-child(3), .metadata-table td:nth-child(3) { width: 22%; }
.metadata-table th:last-child, .metadata-table td:last-child { width: 36%; padding-right: 20px; }
.metadata-table td { padding: 13px 12px; border-bottom: 1px solid var(--rule); color: var(--ink-soft); font-size: 12px; vertical-align: top; overflow-wrap: anywhere; }
.metadata-table tbody tr:last-child td { border-bottom: 0; }
.metadata-table td > strong { color: var(--ink); font-size: 12.5px; font-weight: 600; }
.metadata-table__inactive td { background: var(--surface-sunk); }
.field-inactive { display: table; margin-top: 6px; padding: 2px 5px; border: 1px solid var(--rule); border-radius: var(--radius-sm); background: var(--surface-sunk); color: var(--ink-faint); font-size: 9.5px; font-weight: 500; }

.technical-details { border: 1px solid var(--rule); border-radius: var(--radius-lg); background: var(--surface); box-shadow: var(--shadow-sm); overflow: hidden; }
.technical-details > summary { display: flex; align-items: baseline; justify-content: space-between; gap: 16px; padding: 15px 20px; cursor: pointer; list-style-position: inside; }
.technical-details > summary:hover { background: var(--surface-hover); }
.technical-details > summary span { font-size: 13px; font-weight: 600; }
.technical-details > summary small { color: var(--ink-faint); font-size: 10.5px; font-weight: 400; text-align: right; }
.technical-details__body { padding: 20px; border-top: 1px solid var(--rule); }
.technical-summary { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px 20px; }
.technical-summary > div { min-width: 0; }
.technical-summary dt { color: var(--ink-faint); font-size: 10px; font-weight: 600; text-transform: uppercase; }
.technical-summary dd { margin: 4px 0 0; color: var(--ink-soft); font-size: 11.5px; overflow-wrap: anywhere; }
.technical-structure { margin-top: 22px; padding-top: 18px; border-top: 1px solid var(--rule); }
.technical-structure h3 { margin-bottom: 10px; font-size: 12.5px; }
.technical-structure dl { border: 1px solid var(--rule); border-radius: var(--radius); overflow: hidden; }
.technical-structure dl > div { display: grid; grid-template-columns: minmax(150px, .35fr) minmax(0, 1fr); gap: 12px; padding: 9px 10px; background: var(--surface-sunk); font-size: 10.5px; }
.technical-structure dl > div + div { border-top: 1px solid var(--rule); }
.technical-structure dt { color: var(--ink); font-weight: 500; }
.technical-structure dd { display: flex; min-width: 0; flex-wrap: wrap; gap: 4px 12px; margin: 0; color: var(--ink-faint); overflow-wrap: anywhere; }

@media (max-width: 900px) {
  .relationship-detail__head { align-items: flex-start; flex-direction: column; }
  .relationship-detail__controls { width: 100%; justify-content: space-between; }
  .relationship-detail__status { justify-content: flex-start; }
  .summary-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}

@media (max-width: 700px) {
  .relationship-detail__controls { align-items: stretch; flex-direction: column; }
  .definition-picker { width: 100%; }
  .relationship-map { grid-template-columns: minmax(0, 1fr); gap: 14px; }
  .relationship-map__connector { padding: 6px 0; }
  .relationship-map__connector svg { width: 44px; transform: rotate(90deg); }
  .endpoint-grid, .bounds-grid, .policy-grid { grid-template-columns: minmax(0, 1fr); }
  .metadata-table thead { position: absolute; width: 1px; height: 1px; margin: -1px; overflow: hidden; clip: rect(0, 0, 0, 0); white-space: nowrap; }
  .metadata-table, .metadata-table tbody, .metadata-table tr, .metadata-table td { display: block; width: 100% !important; }
  .metadata-table tr { padding: 13px 16px; border-top: 1px solid var(--rule); }
  .metadata-table td, .metadata-table td:first-child, .metadata-table td:last-child { display: grid; grid-template-columns: minmax(105px, .36fr) minmax(0, 1fr); gap: 10px; padding: 5px 0; border: 0; }
  .metadata-table td::before { content: attr(data-label); color: var(--ink-faint); font-size: 9.5px; font-weight: 600; letter-spacing: .04em; text-transform: uppercase; }
  .field-inactive { grid-column: 2; }
  .technical-summary { grid-template-columns: minmax(0, 1fr); }
  .technical-details > summary { align-items: flex-start; flex-direction: column; gap: 3px; }
  .technical-details > summary small { text-align: left; }
  .technical-structure dl > div { grid-template-columns: minmax(0, 1fr); gap: 3px; }
}

@media (max-width: 430px) {
  .summary-grid { grid-template-columns: minmax(0, 1fr); }
  .metadata-table td, .metadata-table td:first-child, .metadata-table td:last-child { grid-template-columns: minmax(0, 1fr); gap: 3px; }
  .field-inactive { grid-column: 1; }
  .relationship-detail__error { align-items: flex-start; flex-direction: column; }
}
</style>
