<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { onBeforeRouteLeave, onBeforeRouteUpdate, RouterLink, useRoute, useRouter } from 'vue-router'

import Btn from '../../components/ui/Btn.vue'
import Chip from '../../components/ui/Chip.vue'
import ChoiceSelect from '../../components/ui/ChoiceSelect.vue'
import Empty from '../../components/ui/Empty.vue'
import Panel from '../../components/ui/Panel.vue'
import * as api from '../../lib/api'
import { ENTIRE_BANK_LENS_ID, useAudienceLens } from '../../stores/audienceLens'
import { useSession } from '../../stores/session'

type EditorKind = 'scheme-list' | 'scheme' | 'value' | ''

const route = useRoute()
const router = useRouter()
const session = useSession()
const lensStore = useAudienceLens()
const canGovern = computed(() => session.can('govern'))

const loading = ref(true)
const saving = ref(false)
const error = ref('')
const formError = ref('')
const success = ref('')
const search = ref('')
const schemeFilter = ref(String(route.query.scheme ?? ''))
const editor = ref<EditorKind>('')
const codeEdited = ref(false)
const schemes = ref<api.ClassificationSchemeRow[]>([])
const values = ref<api.ClassificationValueRow[]>([])

const schemeForm = reactive({
  name: '',
  code: '',
  label: '',
  description: '',
  displayOrder: 0,
  state: 'Draft' as api.ClassificationState,
  modified: '',
})

const valueForm = reactive({
  name: '',
  scheme: '',
  code: '',
  label: '',
  description: '',
  displayOrder: 0,
  state: 'Draft' as api.ClassificationState,
  modified: '',
})

const orderedSchemes = computed(() =>
  [...schemes.value].sort(
    (left, right) =>
      (left.display_order ?? 0) - (right.display_order ?? 0) ||
      left.label.localeCompare(right.label),
  ),
)

const selectedScheme = computed(() =>
  schemes.value.find(
    (scheme) => scheme.name === schemeFilter.value || scheme.scheme_code === schemeFilter.value,
  ),
)

const schemeOptions = computed(() =>
  orderedSchemes.value
    .filter((scheme) => scheme.state !== 'Deprecated' || scheme.name === valueForm.scheme)
    .map((scheme) => ({ value: scheme.name, label: scheme.label })),
)

const visibleValues = computed(() => {
  const term = search.value.trim().toLowerCase()
  return values.value
    .filter(
      (value) =>
        !schemeFilter.value ||
        value.scheme === schemeFilter.value ||
        value.scheme === selectedScheme.value?.name ||
        value.scheme === selectedScheme.value?.scheme_code,
    )
    .filter((value) => {
      if (!term) return true
      return [
        value.label,
        value.value_code ?? value.name,
        value.description ?? '',
        value.scheme_label ?? schemeLabel(value.scheme),
      ].some((candidate) => candidate.toLowerCase().includes(term))
    })
    .sort(
      (left, right) =>
        schemeLabel(left.scheme).localeCompare(schemeLabel(right.scheme)) ||
        (left.display_order ?? 0) - (right.display_order ?? 0) ||
        left.label.localeCompare(right.label),
    )
})
const schemeFormDirty = computed(() => {
  if (!schemeForm.name) {
    return Boolean(
      schemeForm.label.trim() || schemeForm.code.trim() || schemeForm.description.trim(),
    )
  }
  const saved = schemes.value.find((scheme) => scheme.name === schemeForm.name)
  if (!saved) return false
  return (
    schemeForm.label !== saved.label ||
    schemeForm.code !== (saved.scheme_code || saved.name) ||
    schemeForm.description !== (saved.description || '') ||
    schemeForm.displayOrder !== (saved.display_order ?? 0)
  )
})
const valueFormDirty = computed(() => {
  if (!valueForm.name) {
    return Boolean(valueForm.label.trim() || valueForm.code.trim() || valueForm.description.trim())
  }
  const saved = values.value.find((value) => value.name === valueForm.name)
  if (!saved) return false
  return (
    valueForm.scheme !== saved.scheme ||
    valueForm.label !== saved.label ||
    valueForm.code !== (saved.value_code || saved.name) ||
    valueForm.description !== (saved.description || '') ||
    valueForm.displayOrder !== (saved.display_order ?? 0)
  )
})
const editorDirty = computed(() =>
  editor.value === 'scheme' ? schemeFormDirty.value : editor.value === 'value' && valueFormDirty.value,
)

onMounted(() => {
  window.addEventListener('beforeunload', warnBeforeUnload)
  void load()
})
onBeforeUnmount(() => window.removeEventListener('beforeunload', warnBeforeUnload))
onBeforeRouteLeave(() => confirmDiscardChanges())
onBeforeRouteUpdate(() => confirmDiscardChanges())

function confirmDiscardChanges() {
  return !editorDirty.value || window.confirm('Discard unsaved classification changes?')
}

function warnBeforeUnload(event: BeforeUnloadEvent) {
  if (!editorDirty.value) return
  event.preventDefault()
}

function canChangeEditor() {
  return confirmDiscardChanges()
}

watch(
  () => route.query.scheme,
  (scheme) => {
    schemeFilter.value = String(scheme ?? '')
  },
)

watch(schemeFilter, (scheme) => {
  const query = { ...route.query }
  if (scheme) query.scheme = scheme
  else delete query.scheme
  if (String(route.query.scheme ?? '') !== scheme) void router.replace({ query })
})

watch(
  () => schemeForm.label,
  (label) => {
    if (!codeEdited.value) schemeForm.code = toCode(label)
  },
)

watch(
  () => valueForm.label,
  (label) => {
    if (!codeEdited.value) valueForm.code = toCode(label)
  },
)

async function load() {
  loading.value = true
  error.value = ''
  try {
    const [schemeRows, valueRows] = await Promise.all([
      api.listClassificationSchemes(),
      api.listClassificationValues({ includeUsageCounts: true }),
    ])
    schemes.value = schemeRows
    values.value = valueRows
    if (
      schemeFilter.value &&
      !schemeRows.some(
        (scheme) => scheme.name === schemeFilter.value || scheme.scheme_code === schemeFilter.value,
      )
    ) {
      schemeFilter.value = ''
    }
  } catch (caught) {
    error.value = caught instanceof Error ? caught.message : 'We could not load business classifications.'
  } finally {
    loading.value = false
  }
}

function schemeLabel(name: string) {
  return schemes.value.find((scheme) => scheme.name === name || scheme.scheme_code === name)?.label ?? name
}

function toCode(value: string) {
  return value
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
}

function startScheme() {
  if (!canGovern.value || !canChangeEditor()) return
  Object.assign(schemeForm, {
    name: '', code: '', label: '', description: '', displayOrder: schemes.value.length, state: 'Draft', modified: '',
  })
  codeEdited.value = false
  formError.value = ''
  success.value = ''
  editor.value = 'scheme'
}

function manageSchemes() {
  if (!canGovern.value || !canChangeEditor()) return
  formError.value = ''
  success.value = ''
  editor.value = 'scheme-list'
}

function editScheme(scheme: api.ClassificationSchemeRow) {
  if (!canGovern.value || !canChangeEditor()) return
  Object.assign(schemeForm, {
    name: scheme.name,
    code: scheme.scheme_code || scheme.name,
    label: scheme.label,
    description: scheme.description || '',
    displayOrder: scheme.display_order ?? 0,
    state: scheme.state,
    modified: scheme.modified || '',
  })
  codeEdited.value = true
  formError.value = ''
  success.value = ''
  editor.value = 'scheme'
}

function startValue() {
  if (!canGovern.value || !canChangeEditor()) return
  Object.assign(valueForm, {
    name: '',
    scheme: selectedScheme.value?.name || orderedSchemes.value.find((scheme) => scheme.state === 'Active')?.name || '',
    code: '',
    label: '',
    description: '',
    displayOrder: values.value.length,
    state: 'Draft',
    modified: '',
  })
  codeEdited.value = false
  formError.value = ''
  success.value = ''
  editor.value = 'value'
}

function editValue(value: api.ClassificationValueRow) {
  if (!canGovern.value || !canChangeEditor()) return
  Object.assign(valueForm, {
    name: value.name,
    scheme: value.scheme,
    code: value.value_code || value.name,
    label: value.label,
    description: value.description || '',
    displayOrder: value.display_order ?? 0,
    state: value.state,
    modified: value.modified || '',
  })
  codeEdited.value = true
  formError.value = ''
  success.value = ''
  editor.value = 'value'
}

function closeEditor() {
  if (!canChangeEditor()) return
  editor.value = ''
  formError.value = ''
}

async function saveScheme() {
  if (!canGovern.value) return
  if (!schemeForm.label.trim() || !schemeForm.code.trim()) {
    formError.value = 'Enter a dimension name and code.'
    return
  }
  saving.value = true
  formError.value = ''
  try {
    const saved = await api.saveClassificationScheme({
      name: schemeForm.name || undefined,
      scheme_code: schemeForm.code.trim(),
      label: schemeForm.label.trim(),
      description: schemeForm.description.trim() || undefined,
      display_order: schemeForm.displayOrder,
      expected_modified: schemeForm.modified || undefined,
    })
    await load()
    editScheme(saved)
    success.value = `${saved.label} was saved.`
  } catch (caught) {
    formError.value = caught instanceof Error ? caught.message : 'The classification dimension could not be saved.'
  } finally {
    saving.value = false
  }
}

async function saveValue() {
  if (!canGovern.value) return
  if (!valueForm.scheme || !valueForm.label.trim() || !valueForm.code.trim()) {
    formError.value = 'Choose a dimension and enter a value name and code.'
    return
  }
  saving.value = true
  formError.value = ''
  try {
    const saved = await api.saveClassificationValue({
      name: valueForm.name || undefined,
      scheme: valueForm.scheme,
      value_code: valueForm.code.trim(),
      label: valueForm.label.trim(),
      description: valueForm.description.trim() || undefined,
      display_order: valueForm.displayOrder,
      expected_modified: valueForm.modified || undefined,
    })
    await load()
    editValue(saved)
    success.value = `${saved.label} was saved.`
  } catch (caught) {
    formError.value = caught instanceof Error ? caught.message : 'The classification value could not be saved.'
  } finally {
    saving.value = false
  }
}

async function transition(kind: Exclude<EditorKind, ''>, state: 'Active' | 'Deprecated') {
  if (!canGovern.value) return
  const name = kind === 'scheme' ? schemeForm.name : valueForm.name
  if (!name) return
  saving.value = true
  formError.value = ''
  try {
    if (kind === 'scheme') {
      await (state === 'Active'
        ? api.activateClassificationScheme(name, schemeForm.modified || undefined)
        : api.deprecateClassificationScheme(name, schemeForm.modified || undefined))
    } else {
      await (state === 'Active'
        ? api.activateClassificationValue(name, valueForm.modified || undefined)
        : api.deprecateClassificationValue(name, valueForm.modified || undefined))
    }
    await load()
    const updated = kind === 'scheme'
      ? schemes.value.find((scheme) => scheme.name === name)
      : values.value.find((value) => value.name === name)
    if (updated) {
      if (kind === 'scheme') editScheme(updated as api.ClassificationSchemeRow)
      else editValue(updated as api.ClassificationValueRow)
    }
    success.value = `${kind === 'scheme' ? schemeForm.label : valueForm.label} is now ${state.toLowerCase()}.`
  } catch (caught) {
    formError.value = caught instanceof Error ? caught.message : 'The lifecycle change could not be completed.'
  } finally {
    saving.value = false
  }
}

function stateTone(state: api.ClassificationState) {
  if (state === 'Active') return 'published' as const
  if (state === 'Draft') return 'draft' as const
  return 'neutral' as const
}

function showEntireBankUsage() {
  lensStore.select(ENTIRE_BANK_LENS_ID)
}
</script>

<template>
  <section class="settings-activity classifications" aria-labelledby="classifications-heading">
    <header class="settings-activity__head">
      <div class="settings-activity__heading">
        <RouterLink :to="{ name: 'templates' }" class="settings-back">
          <svg viewBox="0 0 20 20" aria-hidden="true"><path d="m12 5-5 5 5 5" /></svg>
          Design
        </RouterLink>
        <p class="eyebrow">Governance</p>
        <h1 id="classifications-heading">Business Classifications</h1>
        <p class="settings-activity__intro">
          Define reusable dimensions and values that classify governed object revisions without
          turning those values into business objects or connections.
        </p>
      </div>
      <div v-if="canGovern" class="settings-activity__actions">
        <Btn size="sm" :disabled="loading" @click="startScheme">New dimension</Btn>
        <Btn variant="primary" size="sm" :disabled="loading || !schemes.length" @click="startValue">
          New value
        </Btn>
      </div>
    </header>

    <div v-if="!canGovern" class="settings-guidance" role="note">
      <strong>Read-only access.</strong>
      You can review classification dimensions, values, and usage, but you cannot change them.
    </div>

    <p v-if="success" class="settings-success" role="status">{{ success }}</p>
    <div v-if="error" class="settings-error" role="alert">
      <span>{{ error }}</span><Btn size="sm" @click="load">Try again</Btn>
    </div>

    <div v-else class="classifications__workspace" :class="{ 'classifications__workspace--editing': editor }">
      <Panel title="Classification values" note="Filter by dimension, then review where each active value is used." flush>
        <template #actions>
          <Btn v-if="canGovern && orderedSchemes.length" size="sm" @click="manageSchemes">Manage dimensions</Btn>
        </template>
        <div class="settings-toolbar">
          <label class="settings-toolbar__field" for="classification-search">
            <span class="settings-toolbar__label">Search</span>
            <span class="settings-toolbar__search">
              <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5" /><path d="m16 16 4 4" /></svg>
              <input id="classification-search" v-model="search" type="search" placeholder="Find a classification value" autocomplete="off" :disabled="loading" />
            </span>
          </label>
          <fieldset class="settings-filter" :disabled="loading">
            <legend>Dimension</legend>
            <div class="settings-filter__options">
              <button type="button" :aria-pressed="!schemeFilter" @click="schemeFilter = ''">All</button>
              <button v-for="scheme in orderedSchemes" :key="scheme.name" type="button" :aria-pressed="selectedScheme?.name === scheme.name" @click="schemeFilter = scheme.name">
                {{ scheme.label }}
              </button>
            </div>
          </fieldset>
          <button v-if="search || schemeFilter" type="button" class="settings-toolbar__clear" @click="search = ''; schemeFilter = ''">Clear filters</button>
        </div>

        <p v-if="loading" class="settings-state" role="status">Loading business classifications…</p>
        <Empty v-else-if="!visibleValues.length" :title="values.length ? 'No values match these filters' : 'No classification values yet'" :hint="values.length ? 'Try another search or dimension.' : 'Create a dimension, then add its first value.'" />
        <table v-else class="settings-table">
          <caption>Business classification values</caption>
          <thead><tr><th scope="col">Value</th><th scope="col">Dimension</th><th scope="col">State</th><th scope="col">Used by</th></tr></thead>
          <tbody>
            <tr v-for="value in visibleValues" :key="value.name">
              <td data-label="Value">
                <button v-if="canGovern" type="button" class="classifications__edit" @click="editValue(value)">{{ value.label }}</button>
                <span v-else class="settings-table__name">{{ value.label }}</span>
                <span class="settings-table__description">{{ value.description || value.value_code || value.name }}</span>
              </td>
              <td data-label="Dimension"><Chip tone="kind">{{ value.scheme_label || schemeLabel(value.scheme) }}</Chip></td>
              <td data-label="State"><Chip :tone="stateTone(value.state)">{{ value.state }}</Chip></td>
              <td data-label="Used by">
                <RouterLink
                  :to="{ name: 'landscape.objects', query: { classification: value.name } }"
                  class="settings-row-link"
                  @click="showEntireBankUsage"
                >
                  {{ value.active_usage_count ?? 0 }} active {{ (value.active_usage_count ?? 0) === 1 ? 'object' : 'objects' }}
                </RouterLink>
                <span v-if="value.draft_usage_count" class="classifications__draft-usage">{{ value.draft_usage_count }} in draft</span>
              </td>
            </tr>
          </tbody>
        </table>
      </Panel>

      <Panel v-if="editor === 'scheme-list' && canGovern" title="Classification dimensions" note="Choose a dimension to edit its name, lifecycle, and description.">
        <ul class="classifications__dimensions">
          <li v-for="scheme in orderedSchemes" :key="scheme.name">
            <span><strong>{{ scheme.label }}</strong><small>{{ scheme.description || scheme.scheme_code || scheme.name }}</small></span>
            <Chip :tone="stateTone(scheme.state)">{{ scheme.state }}</Chip>
            <Btn size="sm" @click="editScheme(scheme)">Manage</Btn>
          </li>
        </ul>
      </Panel>

      <Panel v-else-if="editor === 'scheme' && canGovern" :title="schemeForm.name ? 'Edit dimension' : 'New dimension'" note="Dimensions organize related values and drive Object Type rules.">
        <form class="classifications__form" @submit.prevent="saveScheme">
          <p v-if="formError" class="classifications__form-error" role="alert">{{ formError }}</p>
          <label><span>Name</span><input v-model="schemeForm.label" type="text" maxlength="120" :disabled="saving" required /></label>
          <label><span>Description <small>Optional</small></span><textarea v-model="schemeForm.description" rows="3" maxlength="500" :disabled="saving" /></label>
          <label><span>Dimension code</span><input v-model="schemeForm.code" class="mono" type="text" :disabled="saving || Boolean(schemeForm.name)" @input="codeEdited = true" required /></label>
          <div class="classifications__lifecycle">
            <Chip v-if="schemeForm.name" :tone="stateTone(schemeForm.state)">{{ schemeForm.state }}</Chip>
            <Btn v-if="schemeForm.name && schemeForm.state === 'Draft'" type="button" size="sm" :disabled="saving || schemeFormDirty" @click="transition('scheme', 'Active')">Activate</Btn>
            <Btn v-if="schemeForm.name && schemeForm.state === 'Active'" type="button" size="sm" variant="danger" :disabled="saving || schemeFormDirty" @click="transition('scheme', 'Deprecated')">Deprecate</Btn>
            <small v-if="schemeFormDirty">Save or revert edits before changing lifecycle.</small>
          </div>
          <div class="classifications__actions"><Btn type="button" :disabled="saving" @click="closeEditor">Cancel</Btn><Btn type="submit" variant="primary" :loading="saving">Save dimension</Btn></div>
        </form>
      </Panel>

      <Panel v-else-if="editor === 'value' && canGovern" :title="valueForm.name ? 'Edit value' : 'New value'" note="Values are selected on governed object revisions.">
        <form class="classifications__form" @submit.prevent="saveValue">
          <p v-if="formError" class="classifications__form-error" role="alert">{{ formError }}</p>
          <label><span>Dimension</span><ChoiceSelect v-model="valueForm.scheme" :options="schemeOptions" :allow-empty="false" :disabled="saving || Boolean(valueForm.name)" /></label>
          <label><span>Name</span><input v-model="valueForm.label" type="text" maxlength="120" :disabled="saving" required /></label>
          <label><span>Description <small>Optional</small></span><textarea v-model="valueForm.description" rows="3" maxlength="500" :disabled="saving" /></label>
          <label><span>Value code</span><input v-model="valueForm.code" class="mono" type="text" :disabled="saving || Boolean(valueForm.name)" @input="codeEdited = true" required /></label>
          <div class="classifications__lifecycle">
            <Chip v-if="valueForm.name" :tone="stateTone(valueForm.state)">{{ valueForm.state }}</Chip>
            <Btn v-if="valueForm.name && valueForm.state === 'Draft'" type="button" size="sm" :disabled="saving || valueFormDirty" @click="transition('value', 'Active')">Activate</Btn>
            <Btn v-if="valueForm.name && valueForm.state === 'Active'" type="button" size="sm" variant="danger" :disabled="saving || valueFormDirty" @click="transition('value', 'Deprecated')">Deprecate</Btn>
            <small v-if="valueFormDirty">Save or revert edits before changing lifecycle.</small>
          </div>
          <div class="classifications__actions"><Btn type="button" :disabled="saving" @click="closeEditor">Cancel</Btn><Btn type="submit" variant="primary" :loading="saving">Save value</Btn></div>
        </form>
      </Panel>

      <Panel v-else title="How classifications work" note="They describe revisions; they are not Object Kinds, business objects, or connections.">
        <ol class="classifications__explanation"><li><span>1</span><p><strong>Define a dimension</strong> such as Audience or Business capability.</p></li><li><span>2</span><p><strong>Add governed values</strong> such as Students or Rewards optimization.</p></li><li><span>3</span><p><strong>Apply Object Type rules</strong> so revisions expose the right selectors.</p></li></ol>
      </Panel>
    </div>
  </section>
</template>

<style src="./settings.css"></style>
<style scoped>
.classifications__workspace { display: grid; grid-template-columns: minmax(0, 1.2fr) minmax(340px, .8fr); gap: 16px; align-items: start; }
.classifications__edit { padding: 0; border: 0; background: none; color: var(--accent-strong); font-weight: 600; text-align: left; }
.classifications__edit:hover { text-decoration: underline; }
.classifications__draft-usage { display: block; margin-top: 3px; color: var(--ink-faint); font-size: 10px; }
.classifications__dimensions { margin: 0; padding: 0; list-style: none; }
.classifications__dimensions li { display: grid; grid-template-columns: minmax(0, 1fr) auto auto; align-items: center; gap: 10px; padding: 11px 0; border-top: 1px solid var(--rule); }
.classifications__dimensions li:first-child { padding-top: 0; border-top: 0; }
.classifications__dimensions li > span { display: flex; min-width: 0; flex-direction: column; gap: 2px; }
.classifications__dimensions strong { font-size: 12.5px; }
.classifications__dimensions small { color: var(--ink-faint); font-size: 10.5px; }
.classifications__form { display: flex; flex-direction: column; gap: 14px; }
.classifications__form > label { display: flex; flex-direction: column; gap: 6px; color: var(--ink-soft); font-size: 11.5px; font-weight: 600; }
.classifications__form label small { color: var(--ink-faint); font-weight: 400; }
.classifications__form input, .classifications__form textarea { width: 100%; min-height: 42px; padding: 9px 11px; border: 1px solid var(--rule-strong); border-radius: var(--radius); background: var(--ground); color: var(--ink); font-size: 13px; resize: vertical; }
.classifications__form-error { padding: 10px 12px; border: 1px solid var(--block-rule); border-radius: var(--radius); background: var(--block-wash); color: var(--block); font-size: 12px; }
.classifications__lifecycle { display: flex; align-items: center; gap: 8px; min-height: 36px; }
.classifications__lifecycle small { color: var(--ink-faint); font-size: 10.5px; }
.classifications__actions { display: flex; justify-content: flex-end; gap: 8px; }
.classifications__explanation { display: grid; gap: 14px; margin: 0; padding: 0; list-style: none; }
.classifications__explanation li { display: flex; align-items: flex-start; gap: 10px; }
.classifications__explanation li > span { display: grid; width: 24px; height: 24px; flex: none; place-items: center; border-radius: 50%; background: var(--accent-wash); color: var(--accent-strong); font-family: var(--font-mono); font-size: 10px; font-weight: 700; }
.classifications__explanation p { color: var(--ink-soft); font-size: 12px; }
.classifications__explanation strong { color: var(--ink); }
@media (max-width: 960px) { .classifications__workspace { grid-template-columns: minmax(0, 1fr); } }
@media (max-width: 620px) { .settings-activity__actions { width: 100%; } .settings-activity__actions :deep(.btn) { flex: 1; } }
</style>
