<script setup lang="ts">
import { computed, nextTick, onMounted, reactive, ref, watch } from 'vue'
import { RouterLink } from 'vue-router'

import Btn from '../../components/ui/Btn.vue'
import Chip from '../../components/ui/Chip.vue'
import ChoiceSelect from '../../components/ui/ChoiceSelect.vue'
import ConfirmDialog from '../../components/ui/ConfirmDialog.vue'
import Empty from '../../components/ui/Empty.vue'
import Panel from '../../components/ui/Panel.vue'
import * as api from '../../lib/api'
import { useSession } from '../../stores/session'

type PolicyForm = {
  name: string
  label: string
  description: string
  category: 'BANK_POLICY' | 'ADVISORY_CHECK'
  policyType: api.MetadataPolicyType
  severity: api.MetadataPolicySeverity
  enabled: boolean
  scopeLevel: api.MetadataPolicyScopeLevel
  objectKind: string
  objectType: string
  fieldKey: string
  linkDefinition: string
  direction: 'SOURCE' | 'TARGET' | 'EITHER'
  minimumCount: number
  lifecycleStates: string
  requireEffectiveFrom: boolean
  requireEffectiveTo: boolean
}

const session = useSession()
const canGovern = computed(() => session.can('govern'))
const loading = ref(true)
const saving = ref(false)
const deleting = ref(false)
const error = ref('')
const formError = ref('')
const formErrorElement = ref<HTMLElement | null>(null)
const success = ref('')
const categoryFilter = ref('')
const editorOpen = ref(false)
const deleteOpen = ref(false)
const policies = ref<api.MetadataPolicyRow[]>([])
const kinds = ref<api.Kind[]>([])
const types = ref<api.ObjectTypeRow[]>([])
const links = ref<api.LinkDefinitionRow[]>([])
const form = reactive<PolicyForm>(emptyForm())

const categoryOptions = [
  { value: 'BANK_POLICY', label: 'Bank policy' },
  { value: 'ADVISORY_CHECK', label: 'Advisory quality check' },
]
const policyTypeOptions: Array<{ value: api.MetadataPolicyType; label: string }> = [
  { value: 'REQUIRED_FIELD', label: 'Required field' },
  { value: 'REQUIRED_CONNECTION', label: 'Required connection' },
  { value: 'EFFECTIVE_DATE_CONSISTENCY', label: 'Effective-date consistency' },
  { value: 'LIFECYCLE_CONSISTENCY', label: 'Lifecycle consistency' },
  { value: 'BROKEN_REFERENCE', label: 'Broken reference' },
  { value: 'ORPHAN_OBJECT', label: 'Orphan object' },
]
const severityOptions = [
  { value: 'ERROR', label: 'Error — blocks release' },
  { value: 'WARNING', label: 'Warning — review advised' },
]
const scopeOptions = [
  { value: 'DEPLOYMENT', label: 'Entire deployment' },
  { value: 'OBJECT_KIND', label: 'Object Kind' },
  { value: 'OBJECT_TYPE', label: 'Object Type' },
]
const directionOptions = [
  { value: 'EITHER', label: 'Either direction' },
  { value: 'SOURCE', label: 'Object is the source' },
  { value: 'TARGET', label: 'Object is the target' },
]

const visiblePolicies = computed(() =>
  policies.value.filter((policy) => !categoryFilter.value || policy.category === categoryFilter.value),
)
const kindOptions = computed(() =>
  kinds.value
    .filter(
      (kind) =>
        kind.enabled &&
        (kind.definition_state === 'Published' ||
          types.value.some(
            (type) =>
              type.object_kind === kind.name &&
              type.definition_state === 'Published' &&
              Boolean(type.generated_doctype),
          )),
    )
    .map((kind) => ({ value: kind.name, label: kind.kind_name || kind.name })),
)
const typeOptions = computed(() =>
  types.value
    .filter(
      (type) =>
        type.definition_state === 'Published' &&
        Boolean(type.generated_doctype) &&
        (!form.objectKind || type.object_kind === form.objectKind),
    )
    .map((type) => ({ value: type.name, label: type.type_name || type.name })),
)
const linkOptions = computed(() =>
  links.value
    .filter((link) => link.enabled && link.definition_state === 'Published')
    .map((link) => ({ value: link.name, label: link.link_name || link.name })),
)
const bankCount = computed(
  () => policies.value.filter((policy) => policy.category === 'BANK_POLICY').length,
)
const advisoryCount = computed(
  () => policies.value.filter((policy) => policy.category === 'ADVISORY_CHECK').length,
)

onMounted(load)

watch(
  () => form.category,
  (category) => {
    if (category === 'ADVISORY_CHECK') form.severity = 'WARNING'
  },
)

watch(
  () => form.objectKind,
  (objectKind) => {
    if (
      form.objectType &&
      !types.value.some(
        (type) =>
          type.name === form.objectType &&
          type.object_kind === objectKind &&
          type.definition_state === 'Published',
      )
    ) {
      form.objectType = ''
    }
  },
)

async function load(preferred?: string) {
  loading.value = true
  error.value = ''
  try {
    const [policyRows, kindRows, typeRows, linkRows] = await Promise.all([
      api.listMetadataPolicies(),
      api.listKinds(),
      api.listObjectTypes(),
      api.listLinkDefinitions(),
    ])
    policies.value = policyRows
    kinds.value = kindRows
    types.value = typeRows
    links.value = linkRows
    if (preferred) editPolicy(policies.value.find((policy) => policy.name === preferred))
  } catch (caught) {
    error.value = caught instanceof Error ? caught.message : 'We could not load governance policies.'
  } finally {
    loading.value = false
  }
}

function emptyForm(): PolicyForm {
  return {
    name: '',
    label: '',
    description: '',
    category: 'BANK_POLICY',
    policyType: 'REQUIRED_FIELD',
    severity: 'ERROR',
    enabled: true,
    scopeLevel: 'DEPLOYMENT',
    objectKind: '',
    objectType: '',
    fieldKey: '',
    linkDefinition: '',
    direction: 'EITHER',
    minimumCount: 1,
    lifecycleStates: '',
    requireEffectiveFrom: false,
    requireEffectiveTo: false,
  }
}

function startNewPolicy() {
  if (!canGovern.value) return
  Object.assign(form, emptyForm())
  formError.value = ''
  success.value = ''
  editorOpen.value = true
}

function editPolicy(policy?: api.MetadataPolicyRow) {
  if (!canGovern.value || !policy || policy.system_managed) return
  Object.assign(form, {
    name: policy.name,
    label: policy.label,
    description: policy.description ?? '',
    category: policy.category === 'ADVISORY_CHECK' ? 'ADVISORY_CHECK' : 'BANK_POLICY',
    policyType: policy.policy_type,
    severity: policy.severity,
    enabled: policy.enabled !== false && policy.enabled !== 0,
    scopeLevel: policy.scope.level,
    objectKind: policy.scope.object_kind ?? '',
    objectType: policy.scope.object_type ?? '',
    fieldKey: policy.configuration.field_key ?? '',
    linkDefinition: policy.configuration.link_definition ?? '',
    direction: policy.configuration.direction ?? 'EITHER',
    minimumCount: policy.configuration.minimum_count ?? 1,
    lifecycleStates: (policy.configuration.lifecycle_states ?? []).join(', '),
    requireEffectiveFrom: Boolean(policy.configuration.require_effective_from),
    requireEffectiveTo: Boolean(policy.configuration.require_effective_to),
  })
  formError.value = ''
  success.value = ''
  editorOpen.value = true
}

function validate() {
  if (!form.label.trim()) return 'Enter a policy name.'
  if (form.scopeLevel === 'OBJECT_KIND' && !form.objectKind) return 'Choose an Object Kind.'
  if (form.scopeLevel === 'OBJECT_TYPE' && !form.objectType) return 'Choose an Object Type.'
  if (
    form.scopeLevel === 'OBJECT_TYPE' &&
    !types.value.some(
      (type) =>
        type.name === form.objectType &&
        type.object_kind === form.objectKind &&
        type.definition_state === 'Published',
    )
  ) {
    return 'Choose an Object Type from the selected Object Kind.'
  }
  if (form.policyType === 'REQUIRED_FIELD' && !form.fieldKey.trim()) return 'Enter the required field key.'
  if (form.policyType === 'REQUIRED_CONNECTION' && !form.linkDefinition) return 'Choose a Relationship Definition.'
  return ''
}

async function savePolicy() {
  if (!canGovern.value) return
  formError.value = validate()
  success.value = ''
  if (formError.value) {
    await focusFormError()
    return
  }
  saving.value = true
  try {
    const saved = await api.saveMetadataPolicy({
      name: form.name || undefined,
      label: form.label.trim(),
      description: form.description.trim(),
      category: form.category,
      policy_type: form.policyType,
      severity: form.category === 'ADVISORY_CHECK' ? 'WARNING' : form.severity,
      enabled: form.enabled,
      scope_level: form.scopeLevel,
      object_kind: form.scopeLevel === 'DEPLOYMENT' ? undefined : form.objectKind || undefined,
      object_type: form.scopeLevel === 'OBJECT_TYPE' ? form.objectType || undefined : undefined,
      field_key: form.policyType === 'REQUIRED_FIELD' ? form.fieldKey.trim() : undefined,
      link_definition:
        form.policyType === 'REQUIRED_CONNECTION' ? form.linkDefinition : undefined,
      direction: form.direction,
      minimum_count: form.minimumCount,
      lifecycle_states: form.lifecycleStates
        .split(',')
        .map((item) => item.trim())
        .filter(Boolean),
      require_effective_from: form.requireEffectiveFrom,
      require_effective_to: form.requireEffectiveTo,
    })
    await load(saved.name)
    success.value = `${saved.label} was saved.`
  } catch (caught) {
    formError.value = caught instanceof Error ? caught.message : 'The policy could not be saved.'
    await focusFormError()
  } finally {
    saving.value = false
  }
}

async function focusFormError() {
  await nextTick()
  formErrorElement.value?.focus()
}

async function deletePolicy() {
  if (!canGovern.value || !form.name) return
  deleting.value = true
  try {
    const label = form.label
    await api.deleteMetadataPolicy(form.name)
    deleteOpen.value = false
    editorOpen.value = false
    Object.assign(form, emptyForm())
    await load()
    success.value = `${label} was deleted.`
  } catch (caught) {
    formError.value = caught instanceof Error ? caught.message : 'The policy could not be deleted.'
  } finally {
    deleting.value = false
  }
}

function categoryLabel(category: api.MetadataPolicyCategory) {
  if (category === 'PLATFORM_INVARIANT') return 'Platform validation'
  if (category === 'ADVISORY_CHECK') return 'Advisory check'
  return 'Bank policy'
}

function policyTypeLabel(type: api.MetadataPolicyType) {
  return policyTypeOptions.find((option) => option.value === type)?.label ?? type
}

function scopeLabel(policy: api.MetadataPolicyRow) {
  if (policy.scope.level === 'OBJECT_TYPE') return policy.scope.object_type || 'Object Type'
  if (policy.scope.level === 'OBJECT_KIND') return policy.scope.object_kind || 'Object Kind'
  return 'Entire deployment'
}
</script>

<template>
  <section class="settings-activity policies" aria-labelledby="policies-heading">
    <header class="settings-activity__head">
      <div class="settings-activity__heading">
        <RouterLink :to="{ name: 'templates' }" class="settings-back">
          <svg viewBox="0 0 20 20" aria-hidden="true"><path d="m12 5-5 5 5 5" /></svg>
          Design
        </RouterLink>
        <h1 id="policies-heading">Governance Policies</h1>
        <p class="settings-activity__intro">
          Configure bank-owned release gates and advisory checks for governed changes.
        </p>
      </div>
      <div class="settings-activity__actions">
        <span class="settings-activity__count" aria-live="polite">
          {{ loading ? 'Loading' : `${policies.length} policies` }}
        </span>
        <Btn v-if="canGovern" variant="primary" size="sm" :disabled="loading" @click="startNewPolicy">
          New policy
        </Btn>
      </div>
    </header>

    <div class="settings-guidance" role="note">
      <strong>Bank-configurable governance.</strong>
      Platform validations run automatically and are not editable policies. These policies evaluate
      metadata changes; they do not evaluate customers or execute banking decisions.
    </div>

    <div v-if="!canGovern" class="settings-guidance" role="note">
      <strong>Read-only access.</strong>
      You can review policies and platform validations, but you do not have permission to create,
      edit, or delete bank policies.
    </div>

    <p v-if="success" class="settings-success" role="status">{{ success }}</p>

    <div v-if="error" class="settings-error" role="alert">
      <span>{{ error }}</span>
      <Btn size="sm" @click="load()">Try again</Btn>
    </div>

    <template v-else>
      <div class="policies__summary" aria-label="Policy categories">
        <button type="button" :aria-pressed="categoryFilter === 'BANK_POLICY'" @click="categoryFilter = categoryFilter === 'BANK_POLICY' ? '' : 'BANK_POLICY'">
          <span class="eyebrow">Bank policies</span><strong>{{ bankCount }}</strong><small>Client-configured release gates</small>
        </button>
        <button type="button" :aria-pressed="categoryFilter === 'ADVISORY_CHECK'" @click="categoryFilter = categoryFilter === 'ADVISORY_CHECK' ? '' : 'ADVISORY_CHECK'">
          <span class="eyebrow">Advisory checks</span><strong>{{ advisoryCount }}</strong><small>Quality signals for review</small>
        </button>
      </div>

      <div class="policies__workspace" :class="{ 'policies__workspace--editing': editorOpen && canGovern }">
        <Panel title="Policy library" note="Errors block release; warnings remain visible for review." flush>
          <p v-if="loading" class="settings-state" role="status">Loading governance policies…</p>
          <Empty v-else-if="!visiblePolicies.length" title="No policies in this category" hint="Clear the category filter or create a bank policy.">
            <Btn v-if="categoryFilter" size="sm" @click="categoryFilter = ''">Show all policies</Btn>
          </Empty>
          <table v-else class="settings-table policies__table">
            <caption>Metadata policy library</caption>
            <thead><tr><th scope="col">Policy</th><th scope="col">Type</th><th scope="col">Scope</th><th scope="col">Effect</th><th scope="col">Ownership</th></tr></thead>
            <tbody>
              <tr v-for="policy in visiblePolicies" :key="policy.name">
                <td data-label="Policy">
                  <button v-if="!policy.system_managed && canGovern" type="button" class="policies__edit" @click="editPolicy(policy)">{{ policy.label }}</button>
                  <span v-else class="settings-table__name">{{ policy.label }}</span>
                  <span class="settings-table__description">{{ policy.description || categoryLabel(policy.category) }}</span>
                </td>
                <td data-label="Type">{{ policyTypeLabel(policy.policy_type) }}</td>
                <td data-label="Scope">{{ scopeLabel(policy) }}</td>
                <td data-label="Effect"><Chip :tone="policy.severity === 'ERROR' ? 'block' : 'warn'">{{ policy.severity === 'ERROR' ? 'Blocks release' : 'Warning' }}</Chip></td>
                <td data-label="Ownership"><Chip :tone="policy.system_managed ? 'kind' : 'neutral'">{{ policy.system_managed ? 'System managed' : 'Bank managed' }}</Chip></td>
              </tr>
            </tbody>
          </table>
        </Panel>

        <Panel v-if="editorOpen && canGovern" :title="form.name ? 'Edit policy' : 'Create policy'" note="Choose the smallest scope that expresses the bank’s requirement.">
          <form class="policies__form" novalidate @submit.prevent="savePolicy">
            <div
              v-if="formError"
              ref="formErrorElement"
              class="policies__form-error"
              role="alert"
              tabindex="-1"
            >
              {{ formError }}
            </div>
            <label class="policies__field" for="policy-label"><span>Name</span><input id="policy-label" v-model="form.label" type="text" maxlength="120" :disabled="saving" required /></label>
            <label class="policies__field" for="policy-description"><span>Description <small>Optional</small></span><textarea id="policy-description" v-model="form.description" rows="2" maxlength="500" :disabled="saving" /></label>
            <div class="policies__form-grid">
              <label class="policies__field" for="policy-category"><span>Category</span><ChoiceSelect id="policy-category" v-model="form.category" :options="categoryOptions" :allow-empty="false" :disabled="saving" /></label>
              <label class="policies__field" for="policy-severity"><span>Effect</span><ChoiceSelect id="policy-severity" v-model="form.severity" :options="severityOptions" :allow-empty="false" :disabled="saving || form.category === 'ADVISORY_CHECK'" /><small v-if="form.category === 'ADVISORY_CHECK'">Advisory checks always remain warnings.</small></label>
            </div>
            <label class="policies__field" for="policy-type"><span>Check</span><ChoiceSelect id="policy-type" v-model="form.policyType" :options="policyTypeOptions" :allow-empty="false" :disabled="saving" /></label>
            <label class="policies__field" for="policy-scope"><span>Scope</span><ChoiceSelect id="policy-scope" v-model="form.scopeLevel" :options="scopeOptions" :allow-empty="false" :disabled="saving" /></label>
            <label v-if="form.scopeLevel !== 'DEPLOYMENT'" class="policies__field" for="policy-kind"><span>Object Kind</span><ChoiceSelect id="policy-kind" v-model="form.objectKind" :options="kindOptions" :allow-empty="false" :disabled="saving" /></label>
            <label v-if="form.scopeLevel === 'OBJECT_TYPE'" class="policies__field" for="policy-object-type"><span>Object Type</span><ChoiceSelect id="policy-object-type" v-model="form.objectType" :options="typeOptions" :allow-empty="false" :disabled="saving || !form.objectKind" /></label>
            <label v-if="form.policyType === 'REQUIRED_FIELD'" class="policies__field" for="policy-field-key"><span>Required field key</span><input id="policy-field-key" v-model="form.fieldKey" type="text" autocomplete="off" :disabled="saving" /></label>
            <template v-if="form.policyType === 'REQUIRED_CONNECTION'">
              <label class="policies__field" for="policy-link"><span>Relationship Definition</span><ChoiceSelect id="policy-link" v-model="form.linkDefinition" :options="linkOptions" :allow-empty="false" :disabled="saving" /></label>
              <div class="policies__form-grid">
                <label class="policies__field" for="policy-direction"><span>Direction</span><ChoiceSelect id="policy-direction" v-model="form.direction" :options="directionOptions" :allow-empty="false" :disabled="saving" /></label>
                <label class="policies__field" for="policy-minimum"><span>Minimum connections</span><input id="policy-minimum" v-model.number="form.minimumCount" type="number" min="1" max="100" :disabled="saving" /></label>
              </div>
            </template>
            <label v-if="form.policyType === 'LIFECYCLE_CONSISTENCY'" class="policies__field" for="policy-lifecycle"><span>Lifecycle states <small>Comma separated</small></span><input id="policy-lifecycle" v-model="form.lifecycleStates" type="text" placeholder="Active, Scheduled" :disabled="saving" /></label>
            <fieldset v-if="form.policyType === 'EFFECTIVE_DATE_CONSISTENCY'" class="policies__checks"><legend>Required dates</legend><label><input v-model="form.requireEffectiveFrom" type="checkbox" :disabled="saving" /> Effective from</label><label><input v-model="form.requireEffectiveTo" type="checkbox" :disabled="saving" /> Effective to</label></fieldset>
            <label class="policies__availability"><input v-model="form.enabled" type="checkbox" :disabled="saving" /><span><strong>Policy enabled</strong><small>Evaluate this policy during review and release.</small></span></label>
            <div class="policies__actions">
              <Btn v-if="form.name" type="button" variant="danger" :disabled="saving" @click="deleteOpen = true">Delete</Btn><span />
              <Btn type="button" :disabled="saving" @click="editorOpen = false">Cancel</Btn>
              <Btn type="submit" variant="primary" :loading="saving">{{ form.name ? 'Save changes' : 'Create policy' }}</Btn>
            </div>
          </form>
        </Panel>

        <Panel v-else title="Evaluation model" note="Every finding names the policy, field or connection path, and a concrete correction.">
          <div class="policies__flow" aria-label="Governance policy evaluation flow"><span>Candidate change</span><b>→</b><span>Applicable policies</span><b>→</b><span>Findings &amp; release gate</span></div>
        </Panel>
      </div>
    </template>

    <ConfirmDialog v-if="canGovern" v-model:open="deleteOpen" title="Delete this policy?" :description="`${form.label} will no longer be evaluated. Existing metadata is not changed.`" confirm-label="Delete policy" tone="danger" :loading="deleting" @confirm="deletePolicy" />
  </section>
</template>

<style src="./settings.css"></style>

<style scoped>
.policies__summary { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
.policies__summary button { display: flex; min-height: 104px; flex-direction: column; align-items: flex-start; padding: 14px; border: 1px solid var(--rule); border-radius: var(--radius-lg); background: var(--surface); text-align: left; box-shadow: var(--shadow-sm); }
.policies__summary button:hover { border-color: var(--rule-strong); }
.policies__summary button[aria-pressed='true'] { border-color: var(--accent-soft); background: var(--accent-wash); }
.policies__summary strong { margin-top: auto; font-size: 23px; }
.policies__summary small { color: var(--ink-faint); font-size: 10.5px; }
.policies__workspace { display: grid; grid-template-columns: minmax(0, 1.15fr) minmax(340px, .85fr); gap: 16px; align-items: start; }
.policies__edit { padding: 0; border: 0; background: none; color: var(--accent-strong); font-weight: 600; text-align: left; }
.policies__edit:hover { text-decoration: underline; }
.policies__form { display: flex; flex-direction: column; gap: 14px; }
.policies__form-error { padding: 10px 12px; border: 1px solid var(--block-rule); border-radius: var(--radius); background: var(--block-wash); color: var(--block); font-size: 12px; }
.policies__field { display: flex; min-width: 0; flex-direction: column; gap: 6px; }
.policies__field > span,
.policies__checks legend { color: var(--ink-soft); font-size: 11.5px; font-weight: 600; }
.policies__field > span small { color: var(--ink-faint); font-weight: 400; }
.policies__field input,
.policies__field textarea { width: 100%; min-height: 42px; padding: 9px 11px; border: 1px solid var(--rule-strong); border-radius: var(--radius); background: var(--ground); font-size: 13px; resize: vertical; }
.policies__form-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
.policies__checks { display: flex; flex-wrap: wrap; gap: 8px 16px; margin: 0; padding: 0; border: 0; }
.policies__checks legend { width: 100%; margin-bottom: 4px; }
.policies__checks label { display: inline-flex; align-items: center; gap: 6px; font-size: 12px; }
.policies__availability { display: flex; align-items: center; gap: 9px; padding: 11px; border: 1px solid var(--rule); border-radius: var(--radius); cursor: pointer; }
.policies__availability > span { display: flex; flex-direction: column; }
.policies__availability strong { font-size: 12px; }
.policies__availability small { color: var(--ink-faint); font-size: 10px; }
.policies input[type='checkbox'] { width: 16px; height: 16px; flex: none; accent-color: var(--accent); }
.policies__actions { display: flex; align-items: center; gap: 8px; padding-top: 4px; }
.policies__actions > span { flex: 1; }
.policies__flow { display: grid; grid-template-columns: 1fr auto 1fr auto 1fr; align-items: center; gap: 8px; }
.policies__flow span { display: grid; min-height: 72px; place-items: center; padding: 10px; border: 1px solid var(--rule); border-radius: var(--radius); background: var(--surface-sunk); color: var(--ink-soft); font-size: 11px; text-align: center; }
.policies__flow b { color: var(--ink-faint); font-weight: 400; }

@media (max-width: 980px) {
  .policies__workspace { grid-template-columns: minmax(0, 1fr); }
}
@media (max-width: 680px) {
  .policies__summary { grid-template-columns: minmax(0, 1fr); }
  .policies__summary button { min-height: 88px; }
  .policies__form-grid { grid-template-columns: minmax(0, 1fr); }
  .policies__flow { grid-template-columns: minmax(0, 1fr); }
  .policies__flow b { transform: rotate(90deg); text-align: center; }
}
@media (max-width: 440px) {
  .policies__actions { flex-wrap: wrap; }
  .policies__actions > span { display: none; }
  .policies__actions :deep(.btn) { flex: 1 1 calc(50% - 8px); }
}
</style>
