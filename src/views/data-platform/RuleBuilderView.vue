<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'

import DataPlatformNav from '../../components/data-platform/DataPlatformNav.vue'
import RuleContractEditor from '../../components/data-platform/RuleContractEditor.vue'
import RuleExpressionEditor from '../../components/data-platform/RuleExpressionEditor.vue'
import RuleTestEditor from '../../components/data-platform/RuleTestEditor.vue'
import Btn from '../../components/ui/Btn.vue'
import ChoiceSelect from '../../components/ui/ChoiceSelect.vue'
import Chip from '../../components/ui/Chip.vue'
import Panel from '../../components/ui/Panel.vue'
import { CommandError } from '../../lib/client'
import * as dataPlatform from '../../lib/dataPlatformApi'

const props = defineProps<{ decision?: string }>()
const router = useRouter()

type StepId = 'identity' | 'contract' | 'logic' | 'tests' | 'review'
type BuilderError = { path: string; message: string; step: StepId; target: string }

const steps: Array<{ id: StepId; label: string }> = [
  { id: 'identity', label: '1 · Identity' },
  { id: 'contract', label: '2 · Contract' },
  { id: 'logic', label: '3 · Logic' },
  { id: 'tests', label: '4 · Tests' },
  { id: 'review', label: '5 · Review' },
]
const currentStep = ref<StepId>('identity')
const context = ref<dataPlatform.RuleBuilderContext | null>(null)
const draft = ref<dataPlatform.RuleDraft>(newDraft())
const loading = ref(true)
const saving = ref(false)
const evaluating = ref(false)
const testing = ref(false)
const publishing = ref(false)
const loadError = ref('')
const actionError = ref('')
const success = ref('')
const evaluation = ref<dataPlatform.RuleEvaluation | null>(null)
const evaluationError = ref('')
const testRun = ref<dataPlatform.RuleTestRun | null>(null)
const testError = ref('')
const reconciliationNotice = ref('')
const errors = ref<BuilderError[]>([])
const errorSummary = ref<HTMLElement | null>(null)
const hydrated = ref(false)
const cleanSignature = ref('')
const testedSignature = ref('')

const currentIndex = computed(() => steps.findIndex((step) => step.id === currentStep.value))
const errorMap = computed(() => Object.fromEntries(errors.value.map((error) => [error.path, error.message])))
const kindOptions = computed(() => (context.value?.decision_kinds?.length ? context.value.decision_kinds : ['Rule', 'Rollup', 'Measure']).map((value) => ({ value, label: value })))
const isDirty = computed(() => signature() !== cleanSignature.value)
const canAuthorEvaluate = computed(() => Boolean((context.value?.engine?.evaluator || context.value?.engine?.id) && (context.value?.engine?.language_profile || context.value?.engine?.profile)))
const testsPassing = computed(() => {
  const summary = testRun.value?.summary
  return Boolean(summary?.total && summary.failed === 0 && summary.passed === summary.total && testedSignature.value === signature())
})
const canPublish = computed(() => testsPassing.value && context.value?.capabilities?.can_publish === true)
const title = computed(() => props.decision ? `Edit ${draft.value.label || 'rule draft'}` : 'Create reusable rule')
const capabilityReasons = computed(() => context.value?.capabilities?.reasons ?? [])

onMounted(load)
watch(() => props.decision, load)
watch(draft, () => {
  if (!hydrated.value) return
  success.value = ''
  actionError.value = ''
  evaluation.value = null
  evaluationError.value = ''
}, { deep: true })

function newDraft(): dataPlatform.RuleDraft {
  return {
    name: null,
    modified: null,
    contract_revision: 2,
    decision_code: '',
    label: '',
    version: 1,
    description: '',
    decision_kind: 'Rule',
    grain: '',
    feel_expression: '',
    inputs: [],
    outputs: [],
    tests: [],
  }
}

function signature() {
  return JSON.stringify({
    decision_code: draft.value.decision_code,
    contract_revision: draft.value.contract_revision,
    label: draft.value.label,
    version: draft.value.version,
    description: draft.value.description,
    decision_kind: draft.value.decision_kind,
    grain: draft.value.grain,
    feel_expression: draft.value.feel_expression,
    inputs: draft.value.inputs,
    outputs: draft.value.outputs,
    tests: draft.value.tests,
  })
}

function hydrate(value?: dataPlatform.RuleDraft | null) {
  hydrated.value = false
  draft.value = value ? {
    ...newDraft(),
    name: value.name,
    modified: value.modified,
    contract_revision: value.contract_revision,
    decision_code: value.decision_code,
    label: value.label,
    version: value.version,
    description: value.description,
    decision_kind: value.decision_kind,
    grain: value.grain || '',
    feel_expression: value.feel_expression,
    inputs: (value.inputs ?? []).map((input) => ({ ...input })),
    outputs: (value.outputs ?? []).map((output) => ({
      ...output,
      expression: output.expression ?? ((value.outputs?.length ?? 0) === 1 ? value.feel_expression : ''),
    })),
    tests: (value.tests ?? []).map((test) => ({ ...test, inputs: { ...test.inputs }, expected: { ...test.expected } })),
  } : newDraft()
  cleanSignature.value = signature()
  nextTick(() => { hydrated.value = true })
}

async function load() {
  loading.value = true
  loadError.value = ''
  actionError.value = ''
  errors.value = []
  try {
    context.value = await dataPlatform.getRuleBuilderContext(props.decision)
    if (props.decision && context.value.decision?.contract_revision !== 2) {
      throw new Error('Legacy or unsupported contract revisions are read-only. Copy this record into a new revision 2 Rule instead of editing it in place.')
    }
    hydrate(context.value.decision)
  } catch (caught) {
    loadError.value = errorMessage(caught, 'The rule builder could not be loaded.')
  } finally {
    loading.value = false
  }
}

function validate(step: StepId | 'all' = currentStep.value, completion = true): BuilderError[] {
  const found: BuilderError[] = []
  const include = (candidate: StepId) => step === 'all' || step === candidate
  const add = (path: string, message: string, target: string, targetStep: StepId) => found.push({ path, message, target, step: targetStep })

  if (include('identity')) {
    if (!draft.value.decision_code.trim()) add('decision_code', 'Enter a stable rule code.', 'rule-code', 'identity')
    else if (!/^[A-Z][A-Z0-9_-]*$/.test(draft.value.decision_code.trim())) add('decision_code', 'Use uppercase A-Z, numbers, underscores, or hyphens, starting with A-Z.', 'rule-code', 'identity')
    if (!draft.value.label.trim()) add('label', 'Enter a human-readable label.', 'rule-label', 'identity')
    if (!draft.value.decision_kind) add('decision_kind', 'Choose a rule family.', 'rule-kind', 'identity')
    if (!draft.value.grain?.trim()) add('grain', 'Declare the source-agnostic logical evaluation grain.', 'rule-grain', 'identity')
  }
  if (include('contract')) {
    if (completion && !draft.value.inputs.length) add('inputs', 'Add at least one typed input.', 'rule-input-contract-heading', 'contract')
    if (completion && !draft.value.outputs.length) add('outputs', 'Declare at least one typed output.', 'rule-output-contract-heading', 'contract')
    const inputNames = new Set<string>()
    draft.value.inputs.forEach((input, index) => {
      const name = input.input_name.trim()
      if (!name) add(`inputs.${index}.input_name`, `Input ${index + 1} needs a machine name.`, `rule-input-${index}-name`, 'contract')
      else if (!/^[A-Za-z][A-Za-z0-9_]*$/.test(name)) add(`inputs.${index}.input_name`, `${name} is not a valid FEEL input name.`, `rule-input-${index}-name`, 'contract')
      else if (inputNames.has(name)) add(`inputs.${index}.input_name`, `${name} is duplicated.`, `rule-input-${index}-name`, 'contract')
      inputNames.add(name)
      if (!input.label.trim()) add(`inputs.${index}.label`, `Input ${index + 1} needs a label.`, `rule-input-${index}-label`, 'contract')
      if (!String(input.data_type).trim()) add(`inputs.${index}.data_type`, `${input.label || `Input ${index + 1}`} needs a logical data type.`, `rule-input-${index}-type`, 'contract')
      else if (context.value?.data_types.length && !context.value.data_types.includes(String(input.data_type))) add(`inputs.${index}.data_type`, `${input.data_type} is not supported by contract revision ${draft.value.contract_revision || 2}.`, `rule-input-${index}-type`, 'contract')
      if (!input.cardinality) add(`inputs.${index}.cardinality`, `${input.label || `Input ${index + 1}`} needs One or Many cardinality.`, `rule-input-${index}-cardinality`, 'contract')
    })
    const outputNames = new Set<string>()
    draft.value.outputs.forEach((output, index) => {
      const name = output.output_name.trim()
      if (!name) add(`outputs.${index}.output_name`, `Output ${index + 1} needs a machine name.`, `rule-output-${index}-name`, 'contract')
      else if (!/^[A-Za-z][A-Za-z0-9_]*$/.test(name)) add(`outputs.${index}.output_name`, `${name} is not a valid FEEL output name.`, `rule-output-${index}-name`, 'contract')
      else if (outputNames.has(name)) add(`outputs.${index}.output_name`, `${name} is duplicated.`, `rule-output-${index}-name`, 'contract')
      outputNames.add(name)
      if (!output.label.trim()) add(`outputs.${index}.label`, `Output ${index + 1} needs a label.`, `rule-output-${index}-label`, 'contract')
      if (!String(output.data_type).trim()) add(`outputs.${index}.data_type`, `${output.label || `Output ${index + 1}`} needs a logical data type.`, `rule-output-${index}-type`, 'contract')
      else if (context.value?.data_types.length && !context.value.data_types.includes(String(output.data_type))) add(`outputs.${index}.data_type`, `${output.data_type} is not supported by contract revision ${draft.value.contract_revision || 2}.`, `rule-output-${index}-type`, 'contract')
      if (!output.cardinality) add(`outputs.${index}.cardinality`, `${output.label || `Output ${index + 1}`} needs One or Many cardinality.`, `rule-output-${index}-cardinality`, 'contract')
    })
  }
  if (include('logic') && completion) {
    draft.value.outputs.forEach((output, index) => {
      if (!output.expression?.trim()) add(`outputs.${index}.expression`, `Define the expression for ${output.label || output.output_name || `output ${index + 1}`}.`, `rule-output-${index}-feel-expression`, 'logic')
    })
  }
  if (include('tests')) {
    if (completion && !draft.value.tests.length) add('tests', 'Add at least one executable scenario.', 'rule-test-editor-heading', 'tests')
    const names = new Set<string>()
    draft.value.tests.forEach((test, index) => {
      const name = test.case_name.trim()
      if (!name) add(`tests.${index}.case_name`, `Scenario ${index + 1} needs a name.`, `test-${index}-name`, 'tests')
      else if (names.has(name)) add(`tests.${index}.case_name`, `${name} is duplicated.`, `test-${index}-name`, 'tests')
      names.add(name)
      if (completion) {
        for (const input of draft.value.inputs) {
          const present = Object.prototype.hasOwnProperty.call(test.inputs, input.input_name)
          if (input.required && !present) add(`tests.${index}.inputs.${input.input_name}`, `${name || `Scenario ${index + 1}`} must include ${input.label || input.input_name}.`, `test-${index}-input-${input.input_name}-mode`, 'tests')
          else if (present && test.inputs[input.input_name] === null && !input.nullable) add(`tests.${index}.inputs.${input.input_name}`, `${input.label || input.input_name} is non-nullable. Choose a concrete value.`, `test-${index}-input-${input.input_name}-mode`, 'tests')
          else if (present && test.inputs[input.input_name] === '' && input.data_type !== 'string') add(`tests.${index}.inputs.${input.input_name}`, `${input.label || input.input_name} cannot use an empty string for type ${input.data_type}.`, `test-${index}-input-${input.input_name}-mode`, 'tests')
        }
        for (const output of draft.value.outputs) {
          const present = Object.prototype.hasOwnProperty.call(test.expected, output.output_name)
          if (!present) add(`tests.${index}.expected.${output.output_name}`, `${name || `Scenario ${index + 1}`} needs expected ${output.label || output.output_name}.`, `test-${index}-output-${output.output_name}-mode`, 'tests')
          else if (test.expected[output.output_name] === null && !output.nullable) add(`tests.${index}.expected.${output.output_name}`, `${output.label || output.output_name} is non-nullable. Choose a concrete expected value.`, `test-${index}-output-${output.output_name}-mode`, 'tests')
          else if (test.expected[output.output_name] === '' && output.data_type !== 'string') add(`tests.${index}.expected.${output.output_name}`, `${output.label || output.output_name} cannot use an empty string for type ${output.data_type}.`, `test-${index}-output-${output.output_name}-mode`, 'tests')
        }
      }
    })
  }
  return found
}

async function showErrors(found: BuilderError[]) {
  errors.value = found
  if (!found.length) return false
  currentStep.value = found[0]!.step
  await nextTick()
  errorSummary.value?.focus()
  return true
}

async function goToError(error: BuilderError) {
  currentStep.value = error.step
  await nextTick()
  document.getElementById(error.target)?.focus()
}

async function next() {
  if (await showErrors(validate(currentStep.value))) return
  errors.value = []
  const nextStep = steps[currentIndex.value + 1]
  if (nextStep) currentStep.value = nextStep.id
}

function previous() {
  errors.value = []
  const previousStep = steps[currentIndex.value - 1]
  if (previousStep) currentStep.value = previousStep.id
}

async function save() {
  reconcileTestsToContract()
  if (await showErrors(validate('all', false))) return null
  saving.value = true
  actionError.value = ''
  success.value = ''
  try {
    const submittedSignature = signature()
    const saved = await dataPlatform.saveRuleDraft(draft.value)
    const keepTests = testedSignature.value === submittedSignature
    const savedOutputs = saved.outputs.length
      ? saved.outputs.map((output) => ({
          ...draft.value.outputs.find((item) => item.output_name === output.output_name),
          ...output,
          expression: output.expression ?? draft.value.outputs.find((item) => item.output_name === output.output_name)?.expression ?? '',
        }))
      : draft.value.outputs
    hydrate({
      ...draft.value,
      name: saved.name,
      modified: saved.modified,
      version: saved.version,
      decision_code: saved.code,
      label: saved.label,
      description: saved.description,
      decision_kind: saved.kind,
      grain: saved.grain || draft.value.grain,
      feel_expression: saved.feel_expression || draft.value.feel_expression,
      inputs: saved.inputs.length ? saved.inputs : draft.value.inputs,
      outputs: savedOutputs,
      tests: saved.tests.length ? saved.tests : draft.value.tests,
    })
    if (keepTests && signature() === submittedSignature) testedSignature.value = submittedSignature
    else {
      testedSignature.value = ''
      testRun.value = null
    }
    success.value = 'Draft saved with optimistic concurrency evidence.'
    if (!props.decision && saved.name) await router.replace({ name: 'data-platform.rule.edit', params: { decision: saved.name } })
    return saved
  } catch (caught) {
    actionError.value = errorMessage(caught, 'The draft could not be saved.')
    appendServerErrors(caught)
    return null
  } finally {
    saving.value = false
  }
}

async function evaluate(inputs: Record<string, unknown>) {
  const found = [...validate('contract'), ...validate('logic')]
  if (await showErrors(found)) return
  evaluating.value = true
  evaluationError.value = ''
  evaluation.value = null
  try {
    evaluation.value = await dataPlatform.evaluateRule({ draft: draft.value, inputs })
  } catch (caught) {
    evaluationError.value = errorMessage(caught, 'The authoring evaluation failed.')
  } finally {
    evaluating.value = false
  }
}

async function runTests() {
  reconcileTestsToContract()
  const found = [...validate('identity'), ...validate('contract'), ...validate('logic'), ...validate('tests')]
  if (await showErrors(found)) return
  testing.value = true
  testError.value = ''
  testRun.value = null
  try {
    testRun.value = await dataPlatform.runRuleTests({ draft: draft.value, tests: draft.value.tests })
    testedSignature.value = signature()
  } catch (caught) {
    testError.value = errorMessage(caught, 'The backend authoring tests could not run.')
  } finally {
    testing.value = false
  }
}

function updateInputs(next: dataPlatform.RuleInputContract[]) {
  const previous = draft.value.inputs
  draft.value.tests = draft.value.tests.map((test) => {
    const inputs = { ...test.inputs }
    previous.forEach((input, index) => {
      const renamed = next[index]?.input_name
      if (input.input_name && renamed && input.input_name !== renamed && Object.prototype.hasOwnProperty.call(inputs, input.input_name) && !Object.prototype.hasOwnProperty.call(inputs, renamed)) {
        inputs[renamed] = inputs[input.input_name]
        delete inputs[input.input_name]
      }
    })
    return { ...test, inputs }
  })
  draft.value.inputs = next
  reconcileTestsToContract()
}

function updateOutputs(next: dataPlatform.RuleOutputContract[]) {
  const previous = draft.value.outputs
  draft.value.tests = draft.value.tests.map((test) => {
    const expected = { ...test.expected }
    previous.forEach((output, index) => {
      const renamed = next[index]?.output_name
      if (output.output_name && renamed && output.output_name !== renamed && Object.prototype.hasOwnProperty.call(expected, output.output_name) && !Object.prototype.hasOwnProperty.call(expected, renamed)) {
        expected[renamed] = expected[output.output_name]
        delete expected[output.output_name]
      }
    })
    return { ...test, expected }
  })
  draft.value.outputs = next
  draft.value.feel_expression = next.length === 1 ? next[0]?.expression || '' : ''
  reconcileTestsToContract()
}

function updateOutputExpression(index: number, expression: string) {
  draft.value.outputs = draft.value.outputs.map((output, current) => current === index ? { ...output, expression } : output)
  draft.value.feel_expression = draft.value.outputs.length === 1 ? expression : ''
}

function reconcileTestsToContract() {
  const inputNames = new Set(draft.value.inputs.map((input) => input.input_name).filter(Boolean))
  const outputNames = new Set(draft.value.outputs.map((output) => output.output_name).filter(Boolean))
  let removed = 0
  draft.value.tests = draft.value.tests.map((test) => {
    const inputs = Object.fromEntries(Object.entries(test.inputs).filter(([name]) => {
      const keep = inputNames.has(name)
      if (!keep) removed += 1
      return keep
    }))
    const expected = Object.fromEntries(Object.entries(test.expected).filter(([name]) => {
      const keep = outputNames.has(name)
      if (!keep) removed += 1
      return keep
    }))
    return { ...test, inputs, expected }
  })
  if (removed) reconciliationNotice.value = `${removed} stale scenario ${removed === 1 ? 'value was' : 'values were'} removed after the contract changed.`
}

async function publish() {
  if (!canPublish.value) return
  publishing.value = true
  actionError.value = ''
  try {
    const saved = isDirty.value || !draft.value.name ? await save() : { name: draft.value.name }
    if (!saved?.name) return
    await dataPlatform.publishDefinition('Ledger Decision', saved.name)
    await router.push({ name: 'data-platform.rule', params: { decision: saved.name } })
  } catch (caught) {
    actionError.value = errorMessage(caught, 'The backend rejected publication.')
    appendServerErrors(caught)
  } finally {
    publishing.value = false
  }
}

function appendServerErrors(caught: unknown) {
  if (!(caught instanceof CommandError) || !caught.fieldErrors.length) return
  const server = caught.fieldErrors.map((error) => ({
    path: error.path,
    message: error.message,
    step: stepForPath(error.path),
    target: targetForPath(error.path),
  }))
  void showErrors([...errors.value, ...server])
}

function stepForPath(path: string): StepId {
  if (path.includes('expression')) return 'logic'
  if (path.startsWith('inputs') || path.startsWith('outputs')) return 'contract'
  if (path.startsWith('tests')) return 'tests'
  return 'identity'
}

function targetForPath(path: string) {
  if (path === 'inputs') return 'rule-input-contract-heading'
  if (path === 'outputs') return 'rule-output-contract-heading'
  if (path === 'tests') return 'rule-test-editor-heading'
  const input = path.match(/^inputs\.(\d+)\.(input_name|label|data_type|cardinality)$/)
  if (input) return `rule-input-${input[1]}-${input[2] === 'input_name' ? 'name' : input[2] === 'data_type' ? 'type' : input[2]}`
  const output = path.match(/^outputs\.(\d+)\.(output_name|label|data_type|cardinality)$/)
  if (output) return `rule-output-${output[1]}-${output[2] === 'output_name' ? 'name' : output[2] === 'data_type' ? 'type' : output[2]}`
  const outputExpression = path.match(/^outputs\.(\d+)\.expression$/)
  if (outputExpression) return `rule-output-${outputExpression[1]}-feel-expression`
  const test = path.match(/^tests\.(\d+)\.case_name$/)
  if (test) return `test-${test[1]}-name`
  const testValue = path.match(/^tests\.(\d+)\.(inputs|expected)\.([^.]+)$/)
  if (testValue) return `test-${testValue[1]}-${testValue[2] === 'inputs' ? 'input' : 'output'}-${testValue[3]}-mode`
  return path.includes('expression') ? 'rule-output-0-feel-expression' : `rule-${path.replaceAll('_', '-')}`
}

function errorMessage(caught: unknown, fallback: string) {
  return caught instanceof Error ? caught.message : fallback
}
</script>

<template>
  <section class="rule-page" aria-labelledby="rule-builder-heading">
    <DataPlatformNav />
    <header class="rule-page__header">
      <div class="rule-page__header-copy">
        <p class="eyebrow">Source-agnostic contract</p>
        <h1 id="rule-builder-heading">{{ title }}</h1>
        <p>Define typed logic and executable examples here. Source fields are mapped later in a separate application.</p>
      </div>
      <div class="rule-page__actions">
        <Chip mono>v{{ draft.version }}</Chip>
        <Chip :tone="!draft.name || isDirty ? 'warn' : 'neutral'">{{ !draft.name ? 'New draft · not saved' : isDirty ? 'Unsaved changes' : 'Draft saved' }}</Chip>
      </div>
    </header>

    <div v-if="loading" class="dp-state" role="status"><span class="dp-state__spinner" aria-hidden="true" /><p>Loading builder contracts…</p></div>
    <div v-else-if="loadError" class="dp-state dp-state--error" role="alert"><p>{{ loadError }}</p><Btn size="sm" @click="load">Try again</Btn></div>

    <template v-else>
      <div v-if="capabilityReasons.length" class="rule-status rule-status--error" role="alert">
        <strong>Backend capability boundary</strong>
        <span v-for="reason in capabilityReasons" :key="reason">{{ reason }}</span>
      </div>

      <div
        v-if="errors.length"
        ref="errorSummary"
        class="rule-error-summary"
        role="alert"
        tabindex="-1"
        aria-labelledby="rule-error-heading"
      >
        <h2 id="rule-error-heading">Fix {{ errors.length }} {{ errors.length === 1 ? 'item' : 'items' }} before continuing</h2>
        <ul><li v-for="error in errors" :key="`${error.path}-${error.message}`"><a :href="`#${error.target}`" @click.prevent="goToError(error)">{{ error.message }}</a></li></ul>
      </div>

      <ol class="rule-wizard" aria-label="Rule builder steps">
        <li v-for="step in steps" :key="step.id"><button type="button" :aria-current="currentStep === step.id ? 'step' : undefined" @click="currentStep = step.id; errors = []">{{ step.label }}</button></li>
      </ol>

      <Panel v-if="currentStep === 'identity'" title="Identity and logical grain" note="A Rule is reusable logic. Its grain defines one evaluation unit without naming a source binding.">
        <div class="rule-form-grid">
          <div class="rule-field">
            <label for="rule-code">Rule code</label>
            <input id="rule-code" v-model.trim="draft.decision_code" class="rule-input mono" :readonly="Boolean(draft.name)" :aria-invalid="Boolean(errorMap.decision_code) || undefined" :aria-describedby="errorMap.decision_code ? 'rule-code-help rule-code-error' : 'rule-code-help'" placeholder="WELCOME_SPEND_ELIGIBILITY" />
            <p id="rule-code-help" class="rule-field__hint">Stable across versions. Use uppercase A-Z, numbers, underscores, or hyphens; a published v2 coexists with v1.</p>
            <span v-if="errorMap.decision_code" id="rule-code-error" class="rule-field__error">{{ errorMap.decision_code }}</span>
          </div>
          <div class="rule-field">
            <label for="rule-label">Label</label>
            <input id="rule-label" v-model.trim="draft.label" class="rule-input" :aria-invalid="Boolean(errorMap.label) || undefined" :aria-describedby="errorMap.label ? 'rule-label-error' : undefined" placeholder="Welcome spend eligibility" />
            <span v-if="errorMap.label" id="rule-label-error" class="rule-field__error">{{ errorMap.label }}</span>
          </div>
          <div class="rule-field">
            <label for="rule-kind">Rule family</label>
            <ChoiceSelect id="rule-kind" v-model="draft.decision_kind" :options="kindOptions" :allow-empty="false" :invalid="Boolean(errorMap.decision_kind)" :described-by="errorMap.decision_kind ? 'rule-kind-error' : undefined" />
            <span v-if="errorMap.decision_kind" id="rule-kind-error" class="rule-field__error">{{ errorMap.decision_kind }}</span>
          </div>
          <div class="rule-field">
            <label for="rule-contract-revision">Contract revision</label>
            <input id="rule-contract-revision" class="rule-input mono" :value="`Revision ${draft.contract_revision || 2}`" disabled />
            <p class="rule-field__hint">Controls the bounded syntax, type system, and mapping capabilities.</p>
          </div>
          <div class="rule-field">
            <label for="rule-grain">Logical evaluation grain</label>
            <input id="rule-grain" v-model.trim="draft.grain" class="rule-input mono" :aria-invalid="Boolean(errorMap.grain) || undefined" :aria-describedby="errorMap.grain ? 'rule-grain-help rule-grain-error' : 'rule-grain-help'" placeholder="SourceRow" />
            <p id="rule-grain-help" class="rule-field__hint">Source-agnostic identity such as SourceRow, Account, or Customer. Applications must prove compatible grain.</p>
            <span v-if="errorMap.grain" id="rule-grain-error" class="rule-field__error">{{ errorMap.grain }}</span>
          </div>
          <div class="rule-field rule-field--wide">
            <label for="rule-description">Description</label>
            <textarea id="rule-description" v-model.trim="draft.description" class="rule-textarea" placeholder="What business decision does this version make?" />
          </div>
        </div>
      </Panel>

      <Panel v-else-if="currentStep === 'contract'" title="Typed contract" note="Declare one or more outputs. Type, nullability, cardinality, order, and grain are versioned contract evidence.">
        <RuleContractEditor
          :inputs="draft.inputs"
          :outputs="draft.outputs"
          :data-types="context?.data_types || []"
          :errors="errorMap"
          @update:inputs="updateInputs"
          @update:outputs="updateOutputs"
        />
      </Panel>

      <Panel v-else-if="currentStep === 'logic'" title="Output logic" note="Each output owns a constrained expression. The backend evaluator validates all outputs together as authoring evidence.">
        <div v-if="draft.outputs.length" class="rule-output-logic-list">
          <article v-for="(output, index) in draft.outputs" :key="output.output_name || index" class="rule-output-logic">
            <header><div><p class="eyebrow">Output {{ index + 1 }}</p><h3>{{ output.label || output.output_name || 'Unnamed output' }}</h3><span class="mono">{{ output.output_name || 'missing_name' }} · {{ output.data_type }}{{ output.cardinality === 'Many' ? '[]' : '' }} · {{ output.nullable ? 'nullable' : 'non-null' }}</span></div><Chip tone="kind">{{ draft.grain || 'Grain missing' }}</Chip></header>
            <RuleExpressionEditor
              :model-value="output.expression || ''"
              :kind="draft.decision_kind"
              :inputs="draft.inputs"
              :outputs="[output]"
              :engine="context?.engine"
              :evaluation="evaluation"
              :loading="evaluating"
              :error="evaluationError"
              :invalid="Boolean(errorMap[`outputs.${index}.expression`])"
              :field-error="errorMap[`outputs.${index}.expression`]"
              :id-prefix="`rule-output-${index}`"
              :guided-available="draft.outputs.length === 1"
              :show-evaluator="index === 0"
              @update:model-value="updateOutputExpression(index, $event)"
              @evaluate="evaluate"
            />
          </article>
        </div>
        <button v-else type="button" class="rule-empty-action" @click="currentStep = 'contract'">Add an output contract before authoring logic</button>
      </Panel>

      <Panel v-else-if="currentStep === 'tests'" title="Test scenarios" note="Publish is gated on backend test evidence for this exact draft.">
        <div id="rule-test-editor-heading" tabindex="-1">
          <RuleTestEditor
            :tests="draft.tests"
            :inputs="draft.inputs"
            :outputs="draft.outputs"
            :test-run="testRun"
            :loading="testing"
            :error="testError"
            :errors="errorMap"
            :can-run="canAuthorEvaluate"
            @update:tests="draft.tests = $event"
            @run="runTests"
          />
        </div>
      </Panel>

      <template v-else>
        <div class="rule-review-grid">
          <Panel title="Version contract" note="This is the source-agnostic artifact applications will pin.">
            <dl class="rule-review-facts">
              <div><dt>Identity</dt><dd>{{ draft.label }} <span class="mono">{{ draft.decision_code }} · v{{ draft.version }}</span></dd></div>
              <div><dt>Family</dt><dd>{{ draft.decision_kind }}</dd></div>
              <div><dt>Grain</dt><dd>{{ draft.grain || 'Not declared' }}</dd></div>
              <div><dt>Contract</dt><dd>Revision {{ draft.contract_revision || 2 }}</dd></div>
              <div><dt>Inputs</dt><dd>{{ draft.inputs.length }} typed inputs</dd></div>
              <div><dt>Outputs</dt><dd>{{ draft.outputs.length }} typed {{ draft.outputs.length === 1 ? 'output' : 'outputs' }}</dd></div>
              <div><dt>Tests</dt><dd>{{ testRun ? `${testRun.summary.passed}/${testRun.summary.total} passing` : 'Not run for this draft' }}</dd></div>
            </dl>
          </Panel>
          <Panel title="Execution boundary" note="Backend metadata is shown without inferred conformance claims.">
            <div class="rule-runtime" :class="{ 'rule-runtime--blocked': !canAuthorEvaluate }">
              <span class="rule-runtime__mark" aria-hidden="true">{{ canAuthorEvaluate ? 'A' : '!' }}</span>
              <div>
                <strong>{{ context?.engine?.evaluator || context?.engine?.id || 'Evaluator not declared' }}</strong>
                <p>{{ context?.engine?.language_profile || context?.engine?.profile || 'Legacy or external-only' }}</p>
                <p v-if="context?.engine?.authoring_only">Authoring only. This does not make the rule Ask-ready.</p>
              </div>
            </div>
          </Panel>
        </div>
        <Panel title="Governed output expressions" note="Each ordered output retains its own readable source with the exact version."><div class="rule-definition-list"><article v-for="output in draft.outputs" :key="output.output_name" class="rule-output-expression"><div><strong>{{ output.label || output.output_name }}</strong><span class="mono">{{ output.output_name }}</span></div><pre class="rule-expression">{{ output.expression || 'No expression defined.' }}</pre></article></div></Panel>
        <p v-if="!testsPassing" class="rule-status rule-status--error">Run every scenario successfully against this exact draft before publishing.</p>
      </template>

      <p v-if="success" class="rule-status" role="status" aria-live="polite">{{ success }}</p>
      <p v-if="reconciliationNotice" class="rule-status" role="status" aria-live="polite">{{ reconciliationNotice }}</p>
      <p v-if="actionError" class="rule-status rule-status--error" role="alert">{{ actionError }}</p>

      <footer class="rule-builder__footer">
        <div class="rule-builder__footer-group"><Btn v-if="currentIndex > 0" @click="previous">Back</Btn></div>
        <div class="rule-builder__footer-group">
          <Btn :loading="saving" :disabled="context?.capabilities?.can_edit !== true" @click="save">Save draft</Btn>
          <Btn v-if="currentStep !== 'review'" variant="primary" @click="next">Continue</Btn>
          <Btn v-else variant="primary" :loading="publishing" :disabled="!canPublish" @click="publish">Publish tested version</Btn>
        </div>
      </footer>
    </template>
  </section>
</template>
