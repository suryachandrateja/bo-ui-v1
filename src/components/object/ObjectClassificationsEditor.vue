<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { onBeforeRouteLeave, onBeforeRouteUpdate } from 'vue-router'

import * as api from '../../lib/api'
import Btn from '../ui/Btn.vue'
import Chip from '../ui/Chip.vue'
import Empty from '../ui/Empty.vue'
import Panel from '../ui/Panel.vue'

const props = defineProps<{ node: string }>()
const emit = defineEmits<{ changed: [] }>()

const loading = ref(true)
const saving = ref('')
const editing = ref('')
const error = ref('')
const saveError = ref('')
const success = ref('')
const view = ref<api.ObjectClassifications | null>(null)
const selected = ref<Record<string, string[]>>({})
const baseline = ref<Record<string, string[]>>({})

const rules = computed(() =>
  [...(view.value?.rules ?? [])]
    .filter((rule) => rule.enabled !== false && rule.enabled !== 0)
    .sort((left, right) => left.display_order - right.display_order),
)
const hasUnsavedChanges = computed(() => rules.value.some((rule) => dirty(rule)))
const panelNote = computed(() =>
  view.value?.will_create_draft
    ? 'Selections belong to revisions. Saving will open a Draft; the Active revision remains unchanged.'
    : 'Object Type rules determine which governed classifications can be applied to this revision.',
)

function confirmDiscard() {
  return !hasUnsavedChanges.value || window.confirm('Discard unsaved classification selections?')
}

function warnBeforeUnload(event: BeforeUnloadEvent) {
  if (!hasUnsavedChanges.value) return
  event.preventDefault()
}

onMounted(() => {
  window.addEventListener('beforeunload', warnBeforeUnload)
  load()
})
onBeforeUnmount(() => window.removeEventListener('beforeunload', warnBeforeUnload))
onBeforeRouteLeave(confirmDiscard)
onBeforeRouteUpdate(confirmDiscard)
watch(() => props.node, load)

async function load() {
  loading.value = true
  error.value = ''
  saveError.value = ''
  success.value = ''
  editing.value = ''
  try {
    const result = await api.getObjectClassifications(props.node)
    apply(result)
  } catch (caught) {
    error.value = caught instanceof Error ? caught.message : 'Business classifications could not be loaded.'
  } finally {
    loading.value = false
  }
}

function apply(result: api.ObjectClassifications) {
  view.value = result
  const next: Record<string, string[]> = {}
  for (const rule of result.rules) next[rule.scheme] = rule.selected.map((item) => item.name)
  selected.value = next
  baseline.value = Object.fromEntries(
    Object.entries(next).map(([scheme, values]) => [scheme, [...values]]),
  )
}

function manageId(scheme: string) {
  return `classification-${scheme}-manage`
}

function editorId(scheme: string) {
  return `classification-${scheme}-editor`
}

async function begin(rule: api.ObjectClassificationRule) {
  editing.value = rule.scheme
  saveError.value = ''
  success.value = ''
  await nextTick()
  document
    .getElementById(editorId(rule.scheme))
    ?.querySelector<HTMLElement>('input:not(:disabled), button:not(:disabled)')
    ?.focus()
}

async function cancel(rule: api.ObjectClassificationRule) {
  selected.value[rule.scheme] = [...(baseline.value[rule.scheme] ?? [])]
  editing.value = ''
  saveError.value = ''
  await nextTick()
  document.getElementById(manageId(rule.scheme))?.focus()
}

function toggle(rule: api.ObjectClassificationRule, value: string) {
  const current = selected.value[rule.scheme] ?? []
  selected.value[rule.scheme] = current.includes(value)
    ? current.filter((item) => item !== value)
    : [...current, value]
}

function chosen(rule: api.ObjectClassificationRule) {
  const names = new Set(selected.value[rule.scheme] ?? [])
  return rule.values.filter((value) => names.has(value.name))
}

function atLimit(rule: api.ObjectClassificationRule, value: string) {
  const maximum = rule.maximum_count
  const current = selected.value[rule.scheme] ?? []
  return maximum !== null && current.length >= maximum && !current.includes(value)
}

function dirty(rule: api.ObjectClassificationRule) {
  return normalized(selected.value[rule.scheme]) !== normalized(baseline.value[rule.scheme])
}

async function save(rule: api.ObjectClassificationRule) {
  saving.value = rule.scheme
  saveError.value = ''
  success.value = ''
  try {
    const result = await api.setObjectClassificationValues(
      props.node,
      rule.scheme,
      selected.value[rule.scheme] ?? [],
    )
    apply(result)
    editing.value = ''
    const changeCount = (result.added?.length ?? 0) + (result.removed?.length ?? 0)
    success.value = changeCount
      ? `${rule.scheme_label || rule.scheme} updated in revision ${result.revision_number ?? ''}.`
      : `${rule.scheme_label || rule.scheme} is current.`
    emit('changed')
    await nextTick()
    document.getElementById(manageId(rule.scheme))?.focus()
  } catch (caught) {
    saveError.value = caught instanceof Error ? caught.message : 'The classification selection could not be saved.'
  } finally {
    saving.value = ''
  }
}

function normalized(values: string[] | undefined) {
  return [...(values ?? [])].sort().join('|')
}

function revisionLabel() {
  if (!view.value?.revision) return 'No editable revision'
  const state = view.value.revision_state || 'Draft'
  return `${state} revision ${view.value.revision_number ?? view.value.revision}`
}

function revisionTone() {
  const state = view.value?.revision_state
  if (state === 'Active') return 'published' as const
  if (state === 'Approved') return 'allow' as const
  if (state === 'Scheduled') return 'warn' as const
  return 'draft' as const
}
</script>

<template>
  <Panel
    v-if="loading || error || rules.length"
    title="Business classifications"
    :note="panelNote"
  >
    <template #actions><Chip v-if="view?.revision" :tone="revisionTone()">{{ revisionLabel() }}</Chip></template>
    <p v-if="loading" class="classifications__state" role="status">Loading business classifications…</p>
    <div v-else-if="error" class="classifications__error" role="alert">
      <span>{{ error }}</span>
      <Btn size="sm" @click="load">Try again</Btn>
    </div>
    <template v-else>
      <p v-if="success" class="classifications__success" role="status">{{ success }}</p>
      <p v-if="!view?.can_manage" class="classifications__readonly">
        You can review the classifications attached to this revision, but you cannot change them.
      </p>
      <article v-for="rule in rules" :key="rule.rule_id || rule.scheme" class="classification">
        <header class="classification__head">
          <div>
            <span class="eyebrow">{{ rule.minimum_count > 0 ? 'Required by Object Type' : 'Optional' }}</span>
            <h3>{{ rule.scheme_label || rule.scheme }}</h3>
            <p>Selections belong to this content revision and follow it through review and release.</p>
          </div>
          <Btn
            v-if="view?.can_manage && editing !== rule.scheme"
            :id="manageId(rule.scheme)"
            size="sm"
            :disabled="Boolean(editing)"
            @click="begin(rule)"
          >Manage</Btn>
        </header>

        <div v-if="editing === rule.scheme" :id="editorId(rule.scheme)" class="classification__editor">
          <div v-if="saveError" class="classifications__error" role="alert">{{ saveError }}</div>
          <fieldset class="classifications__choices" :disabled="saving === rule.scheme">
            <legend class="sr-only">{{ rule.scheme_label || rule.scheme }} assigned to this revision</legend>
            <label v-for="option in rule.values" :key="option.name">
              <input
                type="checkbox"
                :checked="(selected[rule.scheme] ?? []).includes(option.name)"
                :disabled="atLimit(rule, option.name)"
                @change="toggle(rule, option.name)"
              />
              <span><strong>{{ option.label }}</strong><small v-if="option.description">{{ option.description }}</small></span>
            </label>
          </fieldset>
          <Empty
            v-if="!rule.values.length"
            title="No active values are available"
            hint="A governance owner must activate a value in this classification dimension."
          />
          <p v-if="rule.minimum_count > 0 && !(selected[rule.scheme] ?? []).length" class="classifications__requirement">
            At least one value is required before this revision can be approved.
          </p>
          <div class="classifications__actions">
            <Btn type="button" :disabled="saving === rule.scheme" @click="cancel(rule)">Cancel</Btn>
            <Btn type="button" variant="primary" :loading="saving === rule.scheme" :disabled="!dirty(rule)" @click="save(rule)">
              Save to revision
            </Btn>
          </div>
        </div>

        <template v-else>
          <Empty
            v-if="!chosen(rule).length"
            :title="`No ${(rule.scheme_label || rule.scheme).toLowerCase()} selected`"
            :hint="rule.minimum_count > 0 ? 'A selection is required before review.' : 'This classification is optional for this Object Type.'"
          />
          <div v-else class="classifications__chips">
            <Chip v-for="item in chosen(rule)" :key="item.name">{{ item.label }}</Chip>
          </div>
        </template>
      </article>
    </template>
  </Panel>
</template>

<style scoped>
.classifications__state { color: var(--ink-soft); font-size: 12.5px; }
.classifications__error { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 10px 12px; border: 1px solid var(--block-rule); border-radius: var(--radius); background: var(--block-wash); color: var(--block); font-size: 12px; }
.classifications__success { color: var(--allow); font-size: 11.5px; }
.classifications__readonly { margin-bottom: 14px; padding: 10px 12px; border: 1px solid var(--rule); border-radius: var(--radius); background: var(--surface-sunk); color: var(--ink-soft); font-size: 12px; }
.classification { padding-block: 2px; }
.classification + .classification { margin-top: 18px; padding-top: 18px; border-top: 1px solid var(--rule); }
.classification__head { display: flex; align-items: flex-start; justify-content: space-between; gap: 20px; margin-bottom: 12px; }
.classification__head h3 { margin-top: 3px; font-size: 15px; }
.classification__head p { margin-top: 3px; color: var(--ink-faint); font-size: 10.5px; }
.classifications__choices { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 7px; margin: 0; padding: 0; border: 0; }
.classifications__choices label { display: flex; min-height: 48px; align-items: flex-start; gap: 9px; padding: 9px 10px; border: 1px solid var(--rule); border-radius: var(--radius); cursor: pointer; font-size: 12px; }
.classifications__choices label:has(input:checked) { border-color: var(--accent-soft); background: var(--accent-wash); }
.classifications__choices input { width: 16px; height: 16px; flex: none; margin: 2px 0 0; accent-color: var(--accent); }
.classifications__choices label > span { display: flex; min-width: 0; flex-direction: column; }
.classifications__choices small { margin-top: 2px; color: var(--ink-faint); font-size: 10px; }
.classifications__choices label:has(input:disabled) { cursor: not-allowed; opacity: .55; }
.classifications__requirement { margin-top: 9px; color: var(--warn); font-size: 11px; }
.classifications__actions { display: flex; justify-content: flex-end; gap: 8px; margin-top: 14px; }
.classifications__chips { display: flex; flex-wrap: wrap; gap: 6px; }
@media (max-width: 560px) {
  .classifications__choices { grid-template-columns: minmax(0, 1fr); }
  .classifications__error, .classification__head { align-items: flex-start; flex-direction: column; }
}
</style>
