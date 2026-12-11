<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { onBeforeRouteLeave, onBeforeRouteUpdate } from 'vue-router'

import FieldControl from '../../components/object/FieldControl.vue'
import ObjectClassificationsEditor from '../../components/object/ObjectClassificationsEditor.vue'
import Btn from '../../components/ui/Btn.vue'
import Panel from '../../components/ui/Panel.vue'
import * as api from '../../lib/api'
import { useSession } from '../../stores/session'

type FormRow = Record<string, unknown>
type FormGroup = {
  key: string
  label: string
  instructions: string
  displayOrder: number
  repeatable: boolean
  fields: api.ContractField[]
}

const props = defineProps<{ node: string; identity?: api.NodeRow }>()
const emit = defineEmits<{ changed: [] }>()
const session = useSession()

const loading = ref(true)
const error = ref('')
const notice = ref('')
const saving = ref(false)
const view = ref<api.ContentView | null>(null)
const rootValues = ref<FormRow>({})
const repeatableValues = ref<Record<string, FormRow[]>>({})
const fieldErrors = ref<Record<string, string>>({})
const baseline = ref('')
let loadRequest = 0
const editable = computed(() =>
  props.identity
    ? session.can('author', props.identity.object_kind, props.identity.object_type)
    : session.can('author'),
)

const groups = computed<FormGroup[]>(() => {
  const grouped = new Map<string, FormGroup>()
  for (const field of (view.value?.contract ?? []).filter((item) => item.enabled)) {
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

function normalizeValue(field: api.ContractField, value: unknown) {
  if (field.data_type === 'Check') return Boolean(value)
  if (field.data_type === 'JSON' && value && typeof value !== 'string') {
    return JSON.stringify(value, null, 2)
  }
  if (field.data_type === 'Datetime' && typeof value === 'string') return value.replace(' ', 'T')
  return value == null ? '' : String(value)
}

function initialize(source: Record<string, unknown>) {
  const nextRoot: FormRow = {}
  const nextRepeatable: Record<string, FormRow[]> = {}

  for (const group of groups.value) {
    if (group.repeatable) {
      const rows = Array.isArray(source[group.key]) ? (source[group.key] as FormRow[]) : []
      nextRepeatable[group.key] = rows.map((row) =>
        Object.fromEntries(
          group.fields.map((field) => [field.field_key, normalizeValue(field, row[field.field_key])]),
        ),
      )
    } else {
      for (const field of group.fields) {
        nextRoot[field.field_key] = normalizeValue(field, source[field.field_key])
      }
    }
  }

  rootValues.value = nextRoot
  repeatableValues.value = nextRepeatable
  baseline.value = formSnapshot()
}

async function load() {
  const request = ++loadRequest
  const node = props.node
  loading.value = true
  error.value = ''
  notice.value = ''
  view.value = null
  rootValues.value = {}
  repeatableValues.value = {}
  fieldErrors.value = {}
  baseline.value = ''
  try {
    const next = await api.getContent(node)
    if (request !== loadRequest) return
    view.value = next
    initialize(next.draft?.content ?? next.pending?.content ?? next.published?.content ?? {})
  } catch (caught) {
    if (request !== loadRequest) return
    error.value = caught instanceof Error ? caught.message : 'We could not load these details.'
  } finally {
    if (request === loadRequest) loading.value = false
  }
}

function warnBeforeUnload(event: BeforeUnloadEvent) {
  if (!dirty.value) return
  event.preventDefault()
}

onMounted(() => {
  window.addEventListener('beforeunload', warnBeforeUnload)
  load()
})
onBeforeUnmount(() => window.removeEventListener('beforeunload', warnBeforeUnload))
watch(() => props.node, load)

function confirmDiscard() {
  if (!dirty.value) return true
  return window.confirm('You have unsaved configuration changes. Leave without saving?')
}

onBeforeRouteLeave(confirmDiscard)
onBeforeRouteUpdate(confirmDiscard)

function formSnapshot() {
  return JSON.stringify({ root: rootValues.value, repeatable: repeatableValues.value })
}

const dirty = computed(() => editable.value && !loading.value && formSnapshot() !== baseline.value)

function emptyRow(group: FormGroup) {
  return Object.fromEntries(
    group.fields.map((field) => [field.field_key, field.data_type === 'Check' ? false : '']),
  )
}

function addRow(group: FormGroup) {
  repeatableValues.value[group.key] = [...(repeatableValues.value[group.key] ?? []), emptyRow(group)]
}

function removeRow(group: FormGroup, index: number) {
  repeatableValues.value[group.key] = (repeatableValues.value[group.key] ?? []).filter(
    (_row, rowIndex) => rowIndex !== index,
  )
}

function fieldPath(group: FormGroup, field: api.ContractField, rowIndex?: number) {
  return group.repeatable
    ? `${group.key}.${rowIndex ?? 0}.${field.field_key}`
    : field.field_key
}

function controlId(group: FormGroup, field: api.ContractField, rowIndex?: number) {
  return `field-${fieldPath(group, field, rowIndex).replace(/[^a-zA-Z0-9_-]/g, '-')}`
}

function helpId(group: FormGroup, field: api.ContractField, rowIndex?: number) {
  return `${controlId(group, field, rowIndex)}-help`
}

function errorId(group: FormGroup, field: api.ContractField, rowIndex?: number) {
  return `${controlId(group, field, rowIndex)}-error`
}

function describedBy(group: FormGroup, field: api.ContractField, rowIndex?: number) {
  const ids = []
  if (field.instructions) ids.push(helpId(group, field, rowIndex))
  if (fieldErrors.value[fieldPath(group, field, rowIndex)]) ids.push(errorId(group, field, rowIndex))
  return ids.join(' ') || undefined
}

function serializeValue(field: api.ContractField, value: unknown, path: string) {
  if (field.data_type === 'Check') return Boolean(value)
  if (field.data_type === 'JSON') {
    if (value == null || String(value).trim() === '') return null
    try {
      return JSON.parse(String(value))
    } catch {
      fieldErrors.value[path] = 'Enter valid JSON.'
      return undefined
    }
  }
  if (['Currency', 'Float', 'Int', 'Percent'].includes(field.data_type)) {
    if (value == null || String(value).trim() === '') return null
    return field.data_type === 'Int' ? Number.parseInt(String(value), 10) : Number(value)
  }
  if (field.data_type === 'Datetime') return String(value ?? '').replace('T', ' ')
  return value == null ? '' : String(value)
}

function buildPayload() {
  fieldErrors.value = {}
  const payload: Record<string, unknown> = {}

  for (const group of groups.value) {
    if (group.repeatable) {
      payload[group.key] = (repeatableValues.value[group.key] ?? []).map((row, rowIndex) =>
        Object.fromEntries(
          group.fields.map((field) => {
            const path = fieldPath(group, field, rowIndex)
            return [field.field_key, serializeValue(field, row[field.field_key], path)]
          }),
        ),
      )
    } else {
      for (const field of group.fields) {
        const path = fieldPath(group, field)
        payload[field.field_key] = serializeValue(field, rootValues.value[field.field_key], path)
      }
    }
  }

  return payload
}

async function save() {
  if (!editable.value) return
  const payload = buildPayload()
  const invalidPath = Object.keys(fieldErrors.value)[0]
  if (invalidPath) {
    error.value = 'Fix the highlighted field before saving.'
    await nextTick()
    document.getElementById(`field-${invalidPath.replace(/[^a-zA-Z0-9_-]/g, '-')}`)?.focus()
    return
  }

  saving.value = true
  error.value = ''
  notice.value = ''
  try {
    await api.saveContentDraft(props.node, payload)
    await load()
    notice.value = 'Saved'
    emit('changed')
  } catch (caught) {
    error.value = caught instanceof Error ? caught.message : 'We could not save your changes.'
  } finally {
    saving.value = false
  }
}

function classificationsChanged() {
  emit('changed')
}
</script>

<template>
  <div class="configuration">
  <Panel title="Details" :note="view ? `Fields defined by Object Type ${view.object_type_label}.` : undefined">
    <template #actions>
      <span v-if="saving" class="save-state" role="status">Saving…</span>
      <span v-else-if="dirty" class="save-state save-state--dirty">Unsaved changes</span>
      <span v-else-if="notice" class="save-state save-state--saved" role="status">{{ notice }}</span>
    </template>

    <p v-if="error" class="msg msg--error" role="alert">{{ error }}</p>
    <p v-else-if="loading" class="msg" role="status">Loading fields…</p>

    <template v-else>
      <p v-if="!editable" class="msg msg--readonly">
        You have read-only access to this configuration. Its current values remain visible below.
      </p>

      <form class="form" @submit.prevent="save">
      <p v-if="!groups.length" class="empty-state">
        This Object Type does not define any editable fields yet.
      </p>

      <fieldset v-for="group in groups" :key="group.key" class="field-group">
        <legend class="field-group__legend">
          <span>{{ group.label }}</span>
          <span class="field-group__count">
            {{ group.fields.length }} {{ group.fields.length === 1 ? 'field' : 'fields' }}
          </span>
        </legend>
        <p v-if="group.instructions" class="field-group__instructions">{{ group.instructions }}</p>

        <template v-if="group.repeatable">
          <p v-if="!repeatableValues[group.key]?.length" class="repeatable-empty">
            No items added.
          </p>

          <article
            v-for="(row, rowIndex) in repeatableValues[group.key]"
            :key="rowIndex"
            class="repeatable-row"
          >
            <header class="repeatable-row__head">
              <h3>{{ group.label }} {{ rowIndex + 1 }}</h3>
              <button
                v-if="editable"
                type="button"
                class="remove-button"
                :aria-label="`Remove ${group.label} ${rowIndex + 1}`"
                @click="removeRow(group, rowIndex)"
              >
                Remove
              </button>
            </header>

            <div class="field-grid">
              <div v-for="field in group.fields" :key="field.field_key" class="form-field">
                <label class="form-field__label" :for="controlId(group, field, rowIndex)">
                  {{ field.label }}
                  <span v-if="field.required" class="required">Required</span>
                </label>
                <FieldControl
                  v-model="row[field.field_key]"
                  :field="field"
                  :control-id="controlId(group, field, rowIndex)"
                  :described-by="describedBy(group, field, rowIndex)"
                  :invalid="Boolean(fieldErrors[fieldPath(group, field, rowIndex)])"
                  :disabled="!editable"
                />
                <p
                  v-if="field.instructions"
                  :id="helpId(group, field, rowIndex)"
                  class="form-field__help"
                >
                  {{ field.instructions }}
                </p>
                <p
                  v-if="fieldErrors[fieldPath(group, field, rowIndex)]"
                  :id="errorId(group, field, rowIndex)"
                  class="form-field__error"
                >
                  {{ fieldErrors[fieldPath(group, field, rowIndex)] }}
                </p>
              </div>
            </div>
          </article>

          <Btn v-if="editable" size="sm" type="button" @click="addRow(group)">
            Add {{ group.label.toLowerCase() }}
          </Btn>
        </template>

        <div v-else class="field-grid">
          <div v-for="field in group.fields" :key="field.field_key" class="form-field">
            <label class="form-field__label" :for="controlId(group, field)">
              {{ field.label }}
              <span v-if="field.required" class="required">Required</span>
            </label>
            <FieldControl
              v-model="rootValues[field.field_key]"
              :field="field"
              :control-id="controlId(group, field)"
              :described-by="describedBy(group, field)"
              :invalid="Boolean(fieldErrors[fieldPath(group, field)])"
              :disabled="!editable"
            />
            <p v-if="field.instructions" :id="helpId(group, field)" class="form-field__help">
              {{ field.instructions }}
            </p>
            <p
              v-if="fieldErrors[fieldPath(group, field)]"
              :id="errorId(group, field)"
              class="form-field__error"
            >
              {{ fieldErrors[fieldPath(group, field)] }}
            </p>
          </div>
        </div>
      </fieldset>

      <div v-if="editable && groups.length" class="form__actions">
        <Btn
          type="submit"
          variant="primary"
          :loading="saving"
          :disabled="!dirty"
        >
          Save
        </Btn>
      </div>
      </form>
    </template>
  </Panel>
  <ObjectClassificationsEditor
    :key="view?.draft?.revision || view?.pending?.revision || view?.published?.revision || node"
    :node="node"
    @changed="classificationsChanged"
  />
  </div>
</template>

<style scoped>
.configuration { display: flex; min-width: 0; flex-direction: column; gap: 16px; }
.msg {
  color: var(--ink-soft);
  font-size: 12.5px;
}

.msg--error {
  margin-bottom: 16px;
  padding: 10px 12px;
  border: 1px solid var(--block-rule);
  border-radius: var(--radius);
  background: var(--block-wash);
  color: var(--block);
}

.msg--readonly {
  margin-bottom: 16px;
  padding: 10px 12px;
  border: 1px solid var(--rule);
  border-radius: var(--radius);
  background: var(--surface-sunk);
}

.save-state {
  padding-top: 2px;
  color: var(--ink-faint);
  font-size: 11.5px;
  white-space: nowrap;
}

.save-state--dirty { color: var(--warn); }
.save-state--saved { color: var(--allow); }

.form {
  display: flex;
  flex-direction: column;
  gap: 18px;
}

.empty-state,
.repeatable-empty {
  color: var(--ink-soft);
  font-size: 12.5px;
}

.empty-state {
  padding: 22px;
  border: 1px dashed var(--rule-strong);
  border-radius: var(--radius);
  text-align: center;
}

.field-group {
  min-width: 0;
  margin: 0;
  padding: 18px;
  border: 1px solid var(--rule);
  border-radius: var(--radius-lg);
  background: var(--surface-sunk);
}

.field-group__legend {
  display: flex;
  align-items: center;
  gap: 9px;
  padding: 0 7px;
  font-size: 13.5px;
  font-weight: 600;
}

.field-group__count {
  color: var(--ink-faint);
  font-size: 10.5px;
  font-weight: 500;
}

.field-group__instructions {
  max-width: 70ch;
  margin: -2px 0 15px;
  color: var(--ink-soft);
  font-size: 12px;
}

.field-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px;
}

.form-field {
  min-width: 0;
}

.form-field__label {
  display: flex;
  align-items: baseline;
  gap: 7px;
  margin-bottom: 6px;
  color: var(--ink);
  font-size: 12.5px;
  font-weight: 600;
}

.required {
  color: var(--ink-faint);
  font-size: 10.5px;
  font-weight: 500;
}

.form-field__help,
.form-field__error {
  margin-top: 5px;
  font-size: 11.5px;
}

.form-field__help { color: var(--ink-faint); }
.form-field__error { color: var(--block); }

.repeatable-empty { margin-bottom: 12px; }

.repeatable-row {
  margin-bottom: 12px;
  padding: 14px;
  border: 1px solid var(--rule);
  border-radius: var(--radius);
  background: var(--surface);
}

.repeatable-row__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 12px;
}

.repeatable-row__head h3 {
  color: var(--ink-soft);
  font-size: 11.5px;
  font-weight: 600;
}

.remove-button {
  min-height: 30px;
  padding: 3px 7px;
  border: 0;
  border-radius: var(--radius);
  background: transparent;
  color: var(--block);
  font-size: 11.5px;
}

.remove-button:hover { background: var(--block-wash); }

.form__actions {
  display: flex;
  justify-content: flex-end;
  padding-top: 2px;
}

@media (max-width: 700px) {
  .field-grid { grid-template-columns: 1fr; }
  .field-group { padding: 15px; }
  .field-group__legend { align-items: flex-start; flex-direction: column; gap: 1px; }
  .remove-button { min-height: 44px; }
  .form__actions :deep(.btn) { width: 100%; }
}
</style>
