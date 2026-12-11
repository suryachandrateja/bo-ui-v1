<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { onBeforeRouteLeave, onBeforeRouteUpdate, RouterLink } from 'vue-router'

import Btn from '../../components/ui/Btn.vue'
import Chip from '../../components/ui/Chip.vue'
import ChoiceSelect from '../../components/ui/ChoiceSelect.vue'
import Empty from '../../components/ui/Empty.vue'
import Panel from '../../components/ui/Panel.vue'
import * as api from '../../lib/api'
import { useSession } from '../../stores/session'

type RuleUse = 'unused' | 'optional' | 'required'
type DefinitionChoice = 'published' | 'draft'

const props = defineProps<{ objectKind: string; objectType: string }>()
const session = useSession()
const loading = ref(true)
const switching = ref(false)
const governanceLoading = ref(false)
const saving = ref('')
const publishing = ref(false)
const error = ref('')
const governanceError = ref('')
const notice = ref('')
const view = ref<api.ObjectTypeAggregate | null>(null)
const schemes = ref<api.ClassificationSchemeRow[]>([])
const choices = ref<Record<string, RuleUse>>({})
const selectedDefinition = ref<DefinitionChoice>('published')
let loadSequence = 0

const useOptions: Array<{ value: RuleUse; label: string }> = [
  { value: 'unused', label: 'Not used' },
  { value: 'optional', label: 'Optional' },
  { value: 'required', label: 'Required' },
]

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

const hasDraft = computed(() =>
  Boolean(view.value?.available_revisions?.draft || view.value?.draft_revision),
)
const hasPublished = computed(() =>
  Boolean(view.value?.available_revisions?.published || view.value?.published_revision),
)
const definitionOptions = computed(() => {
  const options: Array<{ value: DefinitionChoice; label: string }> = []
  const published = view.value?.available_revisions?.published
  const draft = view.value?.available_revisions?.draft
  if (hasPublished.value || selectedDefinition.value === 'published') {
    options.push({
      value: 'published',
      label: published?.revision_number
        ? `Published · revision ${published.revision_number}`
        : 'Published definition',
    })
  }
  if (hasDraft.value || selectedDefinition.value === 'draft') {
    options.push({
      value: 'draft',
      label: draft?.revision_number ? `Draft changes · revision ${draft.revision_number}` : 'Draft changes',
    })
  }
  return options
})
const selectedRevision = computed(() => view.value?.selected_revision ?? null)
const selectedRevisionNumber = computed(
  () => selectedRevision.value?.revision_number ?? null,
)
const selectedSchemaVersion = computed(() => {
  const revision = selectedRevision.value
  if (!revision) return view.value?.schema_version ?? null
  if (selectedDefinition.value === 'published') {
    return revision.published_schema_version ?? view.value?.schema_version ?? null
  }
  return revision.base_schema_version ?? view.value?.schema_version ?? null
})
const sortedGroups = computed(() =>
  [...(view.value?.groups ?? [])].sort(
    (left, right) =>
      (left.display_order ?? Number.MAX_SAFE_INTEGER) -
      (right.display_order ?? Number.MAX_SAFE_INTEGER),
  ),
)
const canEdit = computed(() => {
  if (!view.value) return false
  if (selectedDefinition.value === 'draft') {
    return Boolean(view.value.capabilities?.can_edit || view.value.can_manage)
  }
  return Boolean(
    !hasDraft.value &&
      (view.value.can_manage || session.can('author', props.objectKind, props.objectType)),
  )
})
const canPublish = computed(() =>
  Boolean(
    selectedDefinition.value === 'draft' &&
      (view.value?.capabilities?.can_publish ??
        session.can('publish', props.objectKind, props.objectType)),
  ),
)
const orderedSchemes = computed(() => {
  const known = new Map(schemes.value.map((scheme) => [scheme.name, scheme]))
  for (const rule of view.value?.classification_rules ?? []) {
    const configured = schemes.value.find(
      (scheme) => scheme.name === rule.scheme || scheme.scheme_code === rule.scheme,
    )
    if (!configured && !known.has(rule.scheme)) {
      known.set(rule.scheme, {
        name: rule.scheme,
        label: rule.scheme_label || rule.scheme,
        state: 'Deprecated',
      })
    }
  }
  return [...known.values()].sort(
    (left, right) =>
      (left.display_order ?? 0) - (right.display_order ?? 0) ||
      left.label.localeCompare(right.label),
  )
})
const dirtySchemes = computed(() =>
  orderedSchemes.value.filter(
    (scheme) => (choices.value[scheme.name] ?? 'unused') !== persistedUse(scheme.name),
  ),
)
const hasUnsavedChoices = computed(() => dirtySchemes.value.length > 0)
const definitionContext = computed(() => {
  if (selectedDefinition.value === 'draft') {
    return hasPublished.value
      ? 'You are inspecting unpublished changes. Existing objects continue to use the Published definition until this Draft is published.'
      : 'You are inspecting the first Draft of this Object Type. It is not available to business objects until it is published.'
  }
  return hasDraft.value
    ? 'This is the definition currently in force for business objects. Draft changes are available for review.'
    : 'This is the definition currently in force for business objects.'
})

onMounted(() => {
  window.addEventListener('beforeunload', warnBeforeUnload)
  void load()
})
onBeforeUnmount(() => window.removeEventListener('beforeunload', warnBeforeUnload))
onBeforeRouteLeave(() => confirmDiscardChanges())
onBeforeRouteUpdate(() => confirmDiscardChanges())
watch(() => [props.objectKind, props.objectType], load)

function confirmDiscardChanges() {
  return (
    !hasUnsavedChoices.value || window.confirm('Discard unsaved classification rule choices?')
  )
}

function warnBeforeUnload(event: BeforeUnloadEvent) {
  if (!hasUnsavedChoices.value) return
  event.preventDefault()
}

async function load() {
  const sequence = ++loadSequence
  loading.value = true
  error.value = ''
  governanceError.value = ''
  notice.value = ''
  view.value = null
  schemes.value = []
  try {
    const [typeResult, schemeResult] = await Promise.allSettled([
      api.getObjectType(props.objectKind, props.objectType, 'current'),
      api.listClassificationSchemes({ states: ['Active'] }),
    ])
    if (sequence !== loadSequence) return
    if (schemeResult.status === 'fulfilled') schemes.value = schemeResult.value
    else {
      governanceError.value =
        schemeResult.reason instanceof Error
          ? schemeResult.reason.message
          : 'Business classifications could not be loaded.'
    }
    if (typeResult.status === 'rejected') throw typeResult.reason

    let aggregate = typeResult.value
    const publishedAvailable = Boolean(
      aggregate.available_revisions?.published || aggregate.published_revision,
    )
    if (publishedAvailable && aggregate.selected_definition !== 'published') {
      aggregate = await api.getObjectType(props.objectKind, props.objectType, 'published')
      if (sequence !== loadSequence) return
    }
    apply(aggregate)
  } catch (caught) {
    if (sequence !== loadSequence) return
    error.value = caught instanceof Error ? caught.message : 'This Object Type could not be loaded.'
  } finally {
    if (sequence === loadSequence) loading.value = false
  }
}

async function retryGovernance() {
  governanceLoading.value = true
  governanceError.value = ''
  try {
    schemes.value = await api.listClassificationSchemes({ states: ['Active'] })
    if (view.value) apply(view.value, { ...choices.value })
  } catch (caught) {
    governanceError.value =
      caught instanceof Error ? caught.message : 'Business classifications could not be loaded.'
  } finally {
    governanceLoading.value = false
  }
}

async function requestDefinition(value: string) {
  if (value !== 'published' && value !== 'draft') return
  if (value === selectedDefinition.value || !view.value) return
  if (!confirmDiscardChanges()) return
  switching.value = true
  error.value = ''
  notice.value = ''
  try {
    const aggregate = await api.getObjectType(props.objectKind, props.objectType, value)
    apply(aggregate)
  } catch (caught) {
    error.value =
      caught instanceof Error ? caught.message : `The ${value} definition could not be loaded.`
  } finally {
    switching.value = false
  }
}

function apply(aggregate: api.ObjectTypeAggregate, preserve: Record<string, RuleUse> = {}) {
  const previous = view.value
  const sameRevisionCoordinates =
    aggregate.draft_revision === previous?.draft_revision &&
    aggregate.published_revision === previous?.published_revision
  const normalized: api.ObjectTypeAggregate = {
    ...aggregate,
    available_revisions:
      aggregate.available_revisions ??
      (sameRevisionCoordinates ? previous?.available_revisions : undefined),
  }
  view.value = normalized
  selectedDefinition.value =
    aggregate.selected_definition ??
    (aggregate.definition_state === 'Draft' ? 'draft' : 'published')
  const next: Record<string, RuleUse> = {}
  for (const scheme of schemes.value) next[scheme.name] = useFor(ruleFor(normalized, scheme.name))
  for (const rule of normalized.classification_rules ?? []) next[rule.scheme] = useFor(rule)
  Object.assign(next, preserve)
  choices.value = next
}

function ruleFor(aggregate: api.ObjectTypeAggregate | null, scheme: string) {
  const configured = schemes.value.find(
    (candidate) => candidate.name === scheme || candidate.scheme_code === scheme,
  )
  return aggregate?.classification_rules?.find(
    (rule) =>
      rule.scheme === scheme ||
      rule.scheme === configured?.name ||
      rule.scheme === configured?.scheme_code,
  )
}

function useFor(rule?: api.ObjectTypeClassificationRule): RuleUse {
  if (!rule || rule.enabled === false || rule.enabled === 0) return 'unused'
  return rule.minimum_count > 0 ? 'required' : 'optional'
}

function persistedUse(scheme: string) {
  return useFor(ruleFor(view.value, scheme))
}

function updateChoice(scheme: string, value: string) {
  if (value === 'unused' || value === 'optional' || value === 'required') {
    choices.value[scheme] = value
  }
}

async function saveRule(scheme: api.ClassificationSchemeRow) {
  if (!view.value || !canEdit.value) return
  saving.value = scheme.name
  error.value = ''
  notice.value = ''
  try {
    const requested = choices.value[scheme.name] ?? 'unused'
    const existing = ruleFor(view.value, scheme.name)
    let updated: api.ObjectTypeAggregate
    if (requested === 'unused' && existing) {
      updated = await api.deleteObjectTypeClassificationRule({
        object_kind: props.objectKind,
        name: props.objectType,
        expected_modified: view.value.modified,
        rule_id: existing.rule_id,
      })
    } else if (requested === 'unused') {
      updated = view.value
    } else {
      updated = await api.setObjectTypeClassificationRule({
        object_kind: props.objectKind,
        name: props.objectType,
        expected_modified: view.value.modified,
        rule_id: existing?.rule_id,
        scheme: scheme.name,
        minimum_count: requested === 'required' ? 1 : 0,
        maximum_count: existing?.maximum_count ?? null,
        enabled: true,
      })
    }
    const pendingChoices = { ...choices.value }
    delete pendingChoices[scheme.name]
    apply(updated, pendingChoices)
    notice.value = `${scheme.label} is ${requested === 'unused' ? 'not used' : requested}. Publish the Draft to make this rule available to objects.`
  } catch (caught) {
    choices.value[scheme.name] = persistedUse(scheme.name)
    error.value =
      caught instanceof Error ? caught.message : 'The classification rule could not be saved.'
  } finally {
    saving.value = ''
  }
}

async function publish() {
  if (!view.value || !canPublish.value || !hasDraft.value || hasUnsavedChoices.value) return
  publishing.value = true
  error.value = ''
  notice.value = ''
  try {
    const published = await api.publishObjectType(
      props.objectKind,
      props.objectType,
      view.value.modified,
    )
    apply(published)
    notice.value = 'Object Type published. Business objects now use this metadata definition.'
  } catch (caught) {
    error.value = caught instanceof Error ? caught.message : 'The Object Type could not be published.'
  } finally {
    publishing.value = false
  }
}

function isSet(value: boolean | number | undefined | null) {
  return value === true || value === 1
}

function isEnabled(value: boolean | number | undefined | null) {
  return value !== false && value !== 0
}

function sortedFields(group: api.ObjectTypeGroupDefinition) {
  return [...(group.fields ?? [])].sort(
    (left, right) =>
      (left.display_order ?? Number.MAX_SAFE_INTEGER) -
      (right.display_order ?? Number.MAX_SAFE_INTEGER),
  )
}

function dataTypeLabel(dataType: string) {
  return typeLabels[dataType] || dataType || 'Not specified'
}

function fieldOptions(field: api.ObjectTypeFieldDefinition) {
  const options = field.options
  if (Array.isArray(options)) return options.filter(Boolean).join(', ')
  if (typeof options !== 'string') return ''
  return options
    .split(/\r?\n|,/)
    .map((option) => option.trim())
    .filter(Boolean)
    .join(', ')
}

function hasConfiguredRule(value: unknown) {
  if (value == null || value === '') return false
  if (Array.isArray(value)) return value.length > 0
  if (typeof value === 'object') return Object.keys(value as Record<string, unknown>).length > 0
  return true
}

function fieldFlags(field: api.ObjectTypeFieldDefinition) {
  const flags: string[] = []
  if (isSet(field.unique_identifier)) flags.push('Unique identifier')
  if (field.source_type && field.source_type !== 'Manual') flags.push(field.source_type)
  if (hasConfiguredRule(field.required_rule)) flags.push('Conditional requirement')
  if (hasConfiguredRule(field.visibility_rule)) flags.push('Conditional visibility')
  return flags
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

function technicalValue(value: unknown) {
  if (value == null || value === '') return 'Not set'
  if (typeof value === 'string') return value
  try {
    return JSON.stringify(value)
  } catch {
    return String(value)
  }
}
</script>

<template>
  <section class="type-detail" aria-labelledby="object-type-heading">
    <nav class="breadcrumb" aria-label="Breadcrumb">
      <RouterLink :to="{ name: 'templates' }">Design</RouterLink><span aria-hidden="true">/</span>
      <RouterLink :to="{ name: 'templates.objects' }">Object Types</RouterLink><span aria-hidden="true">/</span>
      <span aria-current="page">{{ view?.type_name || objectType }}</span>
    </nav>

    <header class="type-detail__head">
      <div class="type-detail__identity">
        <p class="eyebrow">{{ view?.object_kind || objectKind }}</p>
        <h1 id="object-type-heading">{{ view?.type_name || objectType }}</h1>
        <p>This catalog record defines the metadata captured by every object of this type.</p>
      </div>
      <div v-if="view" class="type-detail__controls">
        <label class="definition-picker" for="definition-picker">
          <span>Definition shown</span>
          <ChoiceSelect
            :key="`${selectedDefinition}-${selectedRevision?.name || 'unversioned'}`"
            id="definition-picker"
            :model-value="selectedDefinition"
            :options="definitionOptions"
            :allow-empty="false"
            :disabled="switching || publishing || Boolean(saving) || definitionOptions.length < 2"
            compact
            @update:model-value="requestDefinition"
          />
        </label>
        <div class="type-detail__status">
          <Chip :tone="selectedDefinition === 'draft' ? 'draft' : 'published'">
            {{ selectedDefinition === 'draft' ? 'Draft changes' : 'Published' }}
          </Chip>
          <Chip v-if="view.definition_state === 'Retired'" tone="neutral">Retired</Chip>
          <Btn
            v-if="canPublish && hasDraft"
            variant="primary"
            :loading="publishing"
            :disabled="Boolean(saving) || hasUnsavedChoices || switching"
            @click="publish"
          >
            Publish changes
          </Btn>
        </div>
      </div>
    </header>

    <p v-if="notice" class="type-detail__notice" role="status">{{ notice }}</p>
    <div v-if="error" class="type-detail__error" role="alert">
      <span>{{ error }}</span><Btn v-if="!view" size="sm" @click="load">Try again</Btn>
    </div>
    <p v-if="switching" class="type-detail__switching" role="status">
      Loading the selected definition…
    </p>

    <Panel v-if="loading && !view" title="Object Type catalog record">
      <p class="type-detail__state" role="status">Loading metadata definition…</p>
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
        note="Identity, lifecycle, and version information for the definition shown."
      >
        <dl class="summary-grid">
          <div>
            <dt>Object Kind</dt>
            <dd><Chip tone="kind">{{ view.object_kind }}</Chip></dd>
          </div>
          <div>
            <dt>Lifecycle</dt>
            <dd>{{ view.definition_state === 'Retired' ? 'Retired' : selectedDefinition === 'draft' ? 'Draft' : 'Published' }}</dd>
          </div>
          <div>
            <dt>Definition revision</dt>
            <dd class="tnum">{{ selectedRevisionNumber ? `Revision ${selectedRevisionNumber}` : 'Not recorded' }}</dd>
          </div>
          <div>
            <dt>Schema version</dt>
            <dd class="tnum">{{ selectedSchemaVersion ?? 'Not recorded' }}</dd>
          </div>
          <div>
            <dt>Field groups</dt>
            <dd class="tnum">{{ view.group_count }}</dd>
          </div>
          <div>
            <dt>Metadata fields</dt>
            <dd class="tnum">{{ view.field_count }}</dd>
          </div>
          <div>
            <dt>Last updated</dt>
            <dd>{{ formatDate(selectedRevision?.modified || view.audit?.updated_at || view.modified) }}</dd>
          </div>
          <div>
            <dt>Updated by</dt>
            <dd>{{ selectedRevision?.modified_by || view.audit?.updated_by || 'Not recorded' }}</dd>
          </div>
        </dl>
      </Panel>

      <Panel
        title="Metadata definition"
        note="The ordered groups and fields that objects of this type capture."
        flush
      >
        <Empty
          v-if="!sortedGroups.length"
          title="No metadata fields in this definition"
          hint="This revision defines identity and governance only; it has no field groups."
        />

        <div v-else class="schema-groups">
          <section
            v-for="(group, groupIndex) in sortedGroups"
            :key="group.group_id"
            class="schema-group"
            :aria-labelledby="`schema-group-${group.group_id}`"
          >
            <header class="schema-group__head">
              <div>
                <p class="schema-group__index">Group {{ groupIndex + 1 }}</p>
                <div class="schema-group__title">
                  <h3 :id="`schema-group-${group.group_id}`">{{ group.friendly_name }}</h3>
                  <Chip v-if="isSet(group.repeatable)" tone="neutral">Repeatable</Chip>
                  <Chip v-if="!isEnabled(group.enabled)" tone="neutral">Inactive</Chip>
                </div>
                <p v-if="group.instructions">{{ group.instructions }}</p>
                <p v-else class="schema-group__muted">No group guidance provided.</p>
              </div>
              <span class="schema-group__count tnum">
                {{ group.fields.length }} {{ group.fields.length === 1 ? 'field' : 'fields' }}
              </span>
            </header>

            <p v-if="!group.fields.length" class="schema-group__empty">No fields in this group.</p>
            <table v-else class="metadata-table">
              <caption>{{ group.friendly_name }} metadata fields</caption>
              <thead>
                <tr>
                  <th scope="col">Metadata field</th>
                  <th scope="col">Information type</th>
                  <th scope="col">Requirement</th>
                  <th scope="col">Guidance and values</th>
                </tr>
              </thead>
              <tbody>
                <tr
                  v-for="field in sortedFields(group)"
                  :key="field.field_id"
                  :class="{ 'metadata-table__inactive': !isEnabled(field.enabled) }"
                >
                  <td data-label="Metadata field">
                    <strong>{{ field.friendly_name || field.label || field.field_key }}</strong>
                    <div v-if="fieldFlags(field).length" class="field-flags">
                      <span v-for="flag in fieldFlags(field)" :key="flag">{{ flag }}</span>
                    </div>
                    <span v-if="!isEnabled(field.enabled)" class="field-inactive">Inactive field</span>
                  </td>
                  <td data-label="Information type">{{ dataTypeLabel(field.data_type) }}</td>
                  <td data-label="Requirement">
                    <Chip :tone="isSet(field.required) ? 'warn' : 'neutral'">
                      {{ isSet(field.required) ? 'Required' : 'Optional' }}
                    </Chip>
                  </td>
                  <td data-label="Guidance and values" class="field-guidance">
                    <span v-if="field.instructions">{{ field.instructions }}</span>
                    <span v-else class="field-guidance__muted">No field guidance provided.</span>
                    <span v-if="fieldOptions(field)">
                      <strong>{{ field.data_type === 'Link' ? 'Links to:' : 'Allowed values:' }}</strong>
                      {{ fieldOptions(field) }}
                    </span>
                  </td>
                </tr>
              </tbody>
            </table>
          </section>
        </div>
      </Panel>

      <Panel
        title="Governance contract"
        note="Business classifications that objects of this type may or must use."
      >
        <p v-if="selectedDefinition === 'published' && hasDraft" class="type-detail__readonly">
          The Published contract is read-only because Draft changes already exist. Switch to Draft changes to edit it.
        </p>
        <p v-else-if="!canEdit" class="type-detail__readonly">
          You have read-only access to this governance contract.
        </p>
        <p v-else-if="selectedDefinition === 'published'" class="type-detail__guidance">
          Saving a rule opens Draft changes. The Published definition remains in force until the Draft is published.
        </p>
        <p v-else-if="hasUnsavedChoices" class="type-detail__pending" role="status">
          Save {{ dirtySchemes.length === 1 ? 'this rule' : `${dirtySchemes.length} rules` }} before publishing.
        </p>

        <div v-if="governanceError" class="type-detail__error" role="alert">
          <span>{{ governanceError }}</span>
          <Btn size="sm" :loading="governanceLoading" @click="retryGovernance">Try again</Btn>
        </div>
        <p v-else-if="governanceLoading" class="type-detail__state" role="status">
          Loading business classifications…
        </p>
        <Empty
          v-else-if="!orderedSchemes.length"
          title="No active business classifications"
          hint="A governance owner can create and activate a dimension under Business Classifications."
        >
          <RouterLink :to="{ name: 'templates.classifications' }" class="type-detail__link">
            Open Business Classifications
          </RouterLink>
        </Empty>
        <div v-else class="classification-rules">
          <article v-for="scheme in orderedSchemes" :key="scheme.name" class="classification-rule">
            <div class="classification-rule__copy">
              <div class="classification-rule__title">
                <h3>{{ scheme.label }}</h3>
                <Chip v-if="scheme.state === 'Deprecated'" tone="neutral">Deprecated</Chip>
              </div>
              <p>{{ scheme.description || 'A governed classification dimension configured by the bank.' }}</p>
            </div>
            <label :for="`classification-use-${scheme.name}`" class="classification-rule__control">
              <span>Use on this Object Type</span>
              <ChoiceSelect
                :id="`classification-use-${scheme.name}`"
                :model-value="choices[scheme.name] ?? 'unused'"
                :options="useOptions"
                :allow-empty="false"
                :disabled="!canEdit || saving === scheme.name || publishing || switching"
                compact
                @update:model-value="updateChoice(scheme.name, $event)"
              />
            </label>
            <Btn
              v-if="canEdit"
              size="sm"
              :loading="saving === scheme.name"
              :disabled="publishing || switching || choices[scheme.name] === persistedUse(scheme.name)"
              @click="saveRule(scheme)"
            >Save rule</Btn>
          </article>
        </div>
      </Panel>

      <details class="technical-details">
        <summary>
          <span>Technical details</span>
          <small>System identifiers, storage keys, and revision coordinates</small>
        </summary>
        <div class="technical-details__body">
          <dl class="technical-summary">
            <div><dt>Object Type record</dt><dd><code>{{ view.name }}</code></dd></div>
            <div><dt>Object Type code</dt><dd><code>{{ view.type_code }}</code></dd></div>
            <div><dt>Default object prefix</dt><dd><code>{{ view.default_code_prefix || 'Not set' }}</code></dd></div>
            <div><dt>Version policy</dt><dd><code>{{ view.version_policy || 'Not set' }}</code></dd></div>
            <div><dt>Selected revision</dt><dd><code>{{ selectedRevision?.name || 'Not recorded' }}</code></dd></div>
            <div><dt>Published revision</dt><dd><code>{{ view.published_revision || 'Not set' }}</code></dd></div>
            <div><dt>Draft revision</dt><dd><code>{{ view.draft_revision || 'Not set' }}</code></dd></div>
            <div><dt>Definition checksum</dt><dd><code>{{ selectedRevision?.definition_checksum || 'Not recorded' }}</code></dd></div>
          </dl>

          <section v-if="sortedGroups.length" class="technical-structure" aria-labelledby="technical-structure-heading">
            <h3 id="technical-structure-heading">Storage map</h3>
            <article v-for="group in sortedGroups" :key="group.group_id">
              <header>
                <strong>{{ group.friendly_name }}</strong>
                <code>{{ group.database_name }}</code>
                <span>Group ID <code>{{ group.group_id }}</code></span>
              </header>
              <dl>
                <div v-for="field in sortedFields(group)" :key="field.field_id">
                  <dt>{{ field.friendly_name || field.label }}</dt>
                  <dd>
                    <code>{{ field.field_key }}</code>
                    <span>Field ID <code>{{ field.field_id }}</code></span>
                    <span v-if="hasConfiguredRule(field.required_rule)">Required rule <code>{{ technicalValue(field.required_rule) }}</code></span>
                    <span v-if="hasConfiguredRule(field.visibility_rule)">Visibility rule <code>{{ technicalValue(field.visibility_rule) }}</code></span>
                  </dd>
                </div>
              </dl>
            </article>
          </section>
        </div>
      </details>
    </template>
  </section>
</template>

<style scoped>
.type-detail { display: flex; min-width: 0; flex-direction: column; gap: 18px; }
.breadcrumb { display: flex; flex-wrap: wrap; gap: 6px; color: var(--ink-faint); font-size: 11.5px; }
.breadcrumb a, .type-detail__link { color: var(--accent-strong); font-weight: 600; text-decoration: none; }
.breadcrumb a:hover, .type-detail__link:hover { text-decoration: underline; }
.type-detail__head { display: flex; align-items: flex-end; justify-content: space-between; gap: 24px; }
.type-detail__identity { min-width: 0; }
.type-detail__head h1 { margin-top: 4px; font-size: 27px; letter-spacing: -.02em; overflow-wrap: anywhere; }
.type-detail__identity > p:last-child { max-width: 66ch; margin-top: 5px; color: var(--ink-soft); font-size: 12.5px; }
.type-detail__controls { display: flex; flex: none; align-items: flex-end; gap: 12px; }
.definition-picker { display: flex; width: 228px; min-width: 0; flex-direction: column; gap: 5px; color: var(--ink-soft); font-size: 10.5px; font-weight: 600; }
.type-detail__status { display: flex; flex-wrap: wrap; align-items: center; justify-content: flex-end; gap: 8px; min-height: 36px; }
.type-detail__state, .type-detail__switching { color: var(--ink-soft); font-size: 12.5px; }
.type-detail__switching { padding: 8px 11px; border: 1px solid var(--rule); border-radius: var(--radius); background: var(--surface-sunk); }
.type-detail__notice, .type-detail__error, .type-detail__readonly, .type-detail__guidance { padding: 10px 12px; border-radius: var(--radius); font-size: 12px; }
.type-detail__notice { border: 1px solid var(--allow-rule); background: var(--allow-wash); color: var(--allow); }
.type-detail__error { display: flex; align-items: center; justify-content: space-between; gap: 12px; border: 1px solid var(--block-rule); background: var(--block-wash); color: var(--block); }
.type-detail__readonly { margin-bottom: 14px; border: 1px solid var(--rule); background: var(--surface-sunk); color: var(--ink-soft); }
.type-detail__guidance { margin-bottom: 14px; border: 1px solid var(--accent-soft); background: var(--accent-wash); color: var(--ink-soft); }
.type-detail__pending { margin-bottom: 14px; color: var(--warn); font-size: 11.5px; }

.definition-context { padding: 11px 13px; border: 1px solid var(--allow-rule); border-radius: var(--radius); background: var(--allow-wash); color: var(--ink-soft); font-size: 12px; }
.definition-context strong { margin-right: 5px; color: var(--allow); }
.definition-context--draft { border-color: var(--rule-strong); background: var(--state-draft-wash); }
.definition-context--draft strong { color: var(--state-draft); }

.summary-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 1px; overflow: hidden; border: 1px solid var(--rule); border-radius: var(--radius); background: var(--rule); }
.summary-grid > div { min-width: 0; padding: 13px 14px; background: var(--surface); }
.summary-grid dt { color: var(--ink-faint); font-size: 10.5px; font-weight: 600; letter-spacing: .04em; text-transform: uppercase; }
.summary-grid dd { min-width: 0; margin: 5px 0 0; color: var(--ink); font-size: 12.5px; font-weight: 500; overflow-wrap: anywhere; }

.schema-groups { display: flex; flex-direction: column; }
.schema-group + .schema-group { border-top: 1px solid var(--rule); }
.schema-group__head { display: flex; align-items: flex-start; justify-content: space-between; gap: 20px; padding: 18px 20px 14px; background: var(--surface-sunk); }
.schema-group__head > div { min-width: 0; }
.schema-group__index { margin-bottom: 3px; color: var(--ink-faint); font-family: var(--font-mono); font-size: 9.5px; letter-spacing: .08em; text-transform: uppercase; }
.schema-group__title { display: flex; flex-wrap: wrap; align-items: center; gap: 7px; }
.schema-group__title h3 { font-size: 14px; }
.schema-group__head > div > p:last-child { max-width: 75ch; margin-top: 4px; color: var(--ink-soft); font-size: 11.5px; }
.schema-group__muted { color: var(--ink-faint) !important; }
.schema-group__count { flex: none; color: var(--ink-faint); font-size: 10.5px; }
.schema-group__empty { padding: 18px 20px; color: var(--ink-faint); font-size: 12px; }

.metadata-table { width: 100%; border-collapse: collapse; table-layout: fixed; }
.metadata-table caption { position: absolute; width: 1px; height: 1px; margin: -1px; overflow: hidden; clip: rect(0, 0, 0, 0); white-space: nowrap; }
.metadata-table th { padding: 9px 12px; border-top: 1px solid var(--rule); border-bottom: 1px solid var(--rule); color: var(--ink-faint); font-size: 9.5px; font-weight: 600; letter-spacing: .06em; text-align: left; text-transform: uppercase; }
.metadata-table th:first-child, .metadata-table td:first-child { width: 25%; padding-left: 20px; }
.metadata-table th:nth-child(2), .metadata-table td:nth-child(2) { width: 17%; }
.metadata-table th:nth-child(3), .metadata-table td:nth-child(3) { width: 15%; }
.metadata-table th:last-child, .metadata-table td:last-child { width: 43%; padding-right: 20px; }
.metadata-table td { padding: 13px 12px; border-bottom: 1px solid var(--rule); color: var(--ink-soft); font-size: 12px; vertical-align: top; overflow-wrap: anywhere; }
.metadata-table tbody tr:last-child td { border-bottom: 0; }
.metadata-table td > strong { color: var(--ink); font-size: 12.5px; font-weight: 600; }
.metadata-table__inactive td { background: var(--surface-sunk); }
.field-flags { display: flex; flex-wrap: wrap; gap: 4px; margin-top: 6px; }
.field-flags span, .field-inactive { display: inline-flex; padding: 2px 5px; border: 1px solid var(--rule); border-radius: var(--radius-sm); background: var(--surface-sunk); color: var(--ink-faint); font-size: 9.5px; font-weight: 500; }
.field-inactive { margin-top: 6px; }
.field-guidance { display: flex; flex-direction: column; gap: 5px; }
.field-guidance strong { color: var(--ink); font-weight: 600; }
.field-guidance__muted { color: var(--ink-faint); }

.classification-rules { border: 1px solid var(--rule); border-radius: var(--radius-lg); overflow: hidden; }
.classification-rule { display: grid; grid-template-columns: minmax(0, 1fr) minmax(210px, .45fr) auto; align-items: end; gap: 16px; padding: 15px 16px; }
.classification-rule + .classification-rule { border-top: 1px solid var(--rule); }
.classification-rule__title { display: flex; flex-wrap: wrap; align-items: center; gap: 7px; }
.classification-rule h3 { font-size: 13.5px; }
.classification-rule__copy > p { margin-top: 4px; color: var(--ink-soft); font-size: 11.5px; }
.classification-rule__control { display: flex; min-width: 0; flex-direction: column; gap: 5px; color: var(--ink-soft); font-size: 10.5px; font-weight: 600; }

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
.technical-structure > h3 { margin-bottom: 10px; font-size: 12.5px; }
.technical-structure > article { padding: 12px 0; border-top: 1px solid var(--rule); }
.technical-structure > article > header { display: flex; flex-wrap: wrap; align-items: baseline; gap: 6px 12px; color: var(--ink-soft); font-size: 10.5px; }
.technical-structure > article > header strong { color: var(--ink); font-size: 12px; }
.technical-structure article dl { margin: 9px 0 0; }
.technical-structure article dl > div { display: grid; grid-template-columns: minmax(150px, .35fr) minmax(0, 1fr); gap: 12px; padding: 7px 10px; background: var(--surface-sunk); font-size: 10.5px; }
.technical-structure article dl > div + div { border-top: 1px solid var(--rule); }
.technical-structure dt { color: var(--ink); font-weight: 500; }
.technical-structure dd { display: flex; min-width: 0; flex-wrap: wrap; gap: 4px 12px; margin: 0; color: var(--ink-faint); overflow-wrap: anywhere; }

@media (max-width: 900px) {
  .type-detail__head { align-items: flex-start; flex-direction: column; }
  .type-detail__controls { width: 100%; justify-content: space-between; }
  .type-detail__status { justify-content: flex-start; }
  .summary-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .classification-rule { grid-template-columns: minmax(0, 1fr) minmax(200px, .6fr); align-items: end; }
  .classification-rule > :deep(.btn) { grid-column: 2; justify-self: end; }
}

@media (max-width: 700px) {
  .type-detail__controls { align-items: stretch; flex-direction: column; }
  .definition-picker { width: 100%; }
  .schema-group__head { padding-inline: 16px; }
  .metadata-table thead { position: absolute; width: 1px; height: 1px; margin: -1px; overflow: hidden; clip: rect(0, 0, 0, 0); white-space: nowrap; }
  .metadata-table, .metadata-table tbody, .metadata-table tr, .metadata-table td { display: block; width: 100% !important; }
  .metadata-table tr { padding: 13px 16px; border-top: 1px solid var(--rule); }
  .metadata-table td, .metadata-table td:first-child, .metadata-table td:last-child { display: grid; grid-template-columns: minmax(105px, .36fr) minmax(0, 1fr); gap: 10px; padding: 5px 0; border: 0; }
  .metadata-table td::before { content: attr(data-label); color: var(--ink-faint); font-size: 9.5px; font-weight: 600; letter-spacing: .04em; text-transform: uppercase; }
  .metadata-table td > * { min-width: 0; }
  .field-flags, .field-inactive { grid-column: 2; }
  .classification-rule { grid-template-columns: minmax(0, 1fr); align-items: stretch; }
  .classification-rule > :deep(.btn) { grid-column: 1; justify-self: end; }
  .technical-summary { grid-template-columns: minmax(0, 1fr); }
  .technical-details > summary { align-items: flex-start; flex-direction: column; gap: 3px; }
  .technical-details > summary small { text-align: left; }
  .technical-structure article dl > div { grid-template-columns: minmax(0, 1fr); gap: 3px; }
}

@media (max-width: 430px) {
  .summary-grid { grid-template-columns: minmax(0, 1fr); }
  .schema-group__head { flex-direction: column; gap: 7px; }
  .metadata-table td, .metadata-table td:first-child, .metadata-table td:last-child { grid-template-columns: minmax(0, 1fr); gap: 3px; }
  .field-flags, .field-inactive { grid-column: 1; }
  .type-detail__error { align-items: flex-start; flex-direction: column; }
}
</style>
