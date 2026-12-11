<script setup lang="ts">
import Btn from '../ui/Btn.vue'
import ChoiceSelect from '../ui/ChoiceSelect.vue'
import Chip from '../ui/Chip.vue'
import type {
  RuleInputContract,
  RuleOutputContract,
  RuleTestRun,
  RuleTestScenario,
} from '../../lib/dataPlatformApi'

const props = withDefaults(defineProps<{
  tests: RuleTestScenario[]
  inputs: RuleInputContract[]
  outputs: RuleOutputContract[]
  testRun?: RuleTestRun | null
  loading?: boolean
  error?: string
  errors?: Record<string, string>
  canRun?: boolean
}>(), { errors: () => ({}), canRun: true })

const emit = defineEmits<{
  'update:tests': [value: RuleTestScenario[]]
  run: []
}>()

function addScenario() {
  emit('update:tests', [...props.tests, {
    case_name: `Scenario ${props.tests.length + 1}`,
    description: '',
    inputs: Object.fromEntries(props.inputs.filter((input) => input.required).map((input) => [input.input_name, defaultValue(input)])),
    expected: Object.fromEntries(props.outputs.map((output) => [output.output_name, defaultValue(output)])),
  }])
}

function updateScenario(index: number, patch: Partial<RuleTestScenario>) {
  emit('update:tests', props.tests.map((test, current) => current === index ? { ...test, ...patch } : test))
}

function removeScenario(index: number) {
  emit('update:tests', props.tests.filter((_, current) => current !== index))
}

function formatValue(value: unknown) {
  if (value === null || value === undefined) return ''
  if (typeof value === 'object') return JSON.stringify(value)
  return String(value)
}

function parseValue(raw: string, contract: RuleInputContract | RuleOutputContract): unknown {
  const value = contract.data_type === 'string' ? raw : raw.trim()
  if (contract.cardinality === 'Many') {
    try { return JSON.parse(value) } catch { return value }
  }
  if (contract.data_type === 'number') {
    const parsed = Number(value)
    return Number.isFinite(parsed) ? parsed : value
  }
  if (contract.data_type === 'boolean') return value === 'true'
  return value
}

type ValueMode = 'value' | 'empty' | 'null' | 'omit'

function hasOwn(record: Record<string, unknown>, name: string) {
  return Object.prototype.hasOwnProperty.call(record, name)
}

function valueMode(record: Record<string, unknown>, name: string): ValueMode {
  if (!hasOwn(record, name)) return 'omit'
  if (record[name] === null) return 'null'
  if (record[name] === '') return 'empty'
  return 'value'
}

function modeOptions(contract: RuleInputContract | RuleOutputContract, side: 'inputs' | 'expected') {
  const options = [{ value: 'value', label: 'Concrete value' }]
  if (contract.data_type === 'string' && contract.cardinality !== 'Many') options.push({ value: 'empty', label: 'Empty string' })
  if (contract.nullable) options.push({ value: 'null', label: 'Explicit null' })
  if (side === 'inputs' && 'required' in contract && !contract.required) options.push({ value: 'omit', label: 'Omit optional input' })
  return options
}

function defaultValue(contract: RuleInputContract | RuleOutputContract): unknown {
  if (contract.cardinality === 'Many') return []
  if (contract.data_type === 'number') return 0
  if (contract.data_type === 'boolean') return false
  if (contract.data_type === 'date') return '2026-01-01'
  if (contract.data_type === 'date and time') return '2026-01-01T00:00:00Z'
  return 'example'
}

function setValueMode(
  index: number,
  side: 'inputs' | 'expected',
  name: string,
  mode: string,
  contract: RuleInputContract | RuleOutputContract,
) {
  const scenario = props.tests[index]
  if (!scenario) return
  const next = { ...scenario[side] }
  if (mode === 'omit') delete next[name]
  else if (mode === 'null') next[name] = null
  else if (mode === 'empty') next[name] = ''
  else next[name] = defaultValue(contract)
  updateScenario(index, { [side]: next })
}

function errorPath(index: number, side: 'inputs' | 'expected', name: string) {
  return `tests.${index}.${side}.${name}`
}

function modeExplanation(mode: ValueMode) {
  if (mode === 'empty') return 'The key is present with a zero-length string.'
  if (mode === 'null') return 'The key is present with an explicit null value.'
  return 'The optional input key is absent from the scenario.'
}

function updateValue(index: number, side: 'inputs' | 'expected', name: string, raw: string, contract: RuleInputContract | RuleOutputContract) {
  const scenario = props.tests[index]
  if (!scenario) return
  updateScenario(index, { [side]: { ...scenario[side], [name]: parseValue(raw, contract) } })
}

function resultFor(caseName: string) {
  return props.testRun?.cases.find((result) => result.case_name === caseName)
}
</script>

<template>
  <div class="rule-test-editor">
    <header class="rule-editor-head">
      <div>
        <h3>Executable examples</h3>
        <p>Each scenario documents the contract and must pass on the backend authoring evaluator before publish.</p>
      </div>
      <div class="rule-page__actions">
        <Btn size="sm" @click="addScenario">Add scenario</Btn>
        <Btn size="sm" variant="primary" :loading="loading" :disabled="!tests.length || !canRun" @click="emit('run')">Run all tests</Btn>
      </div>
    </header>

    <p v-if="error" class="rule-status rule-status--error" role="alert">{{ error }}</p>
    <div v-if="testRun" class="rule-test-summary" aria-live="polite">
      <strong>{{ testRun.summary.passed }}/{{ testRun.summary.total }} passing</strong>
      <span v-if="testRun.engine?.authoring_only">Authoring evidence only</span>
      <span>{{ testRun.engine?.language_profile || testRun.engine?.profile || testRun.engine_profile || 'Runtime not declared' }}</span>
    </div>

    <div v-if="tests.length" class="rule-test-cases">
      <article v-for="(test, testIndex) in tests" :key="testIndex" class="rule-test-case">
        <header>
          <div class="rule-field">
            <label :for="`test-${testIndex}-name`">Scenario name</label>
            <input
              :id="`test-${testIndex}-name`"
              class="rule-input"
              :value="test.case_name"
              :aria-invalid="Boolean(errors[`tests.${testIndex}.case_name`]) || undefined"
              :aria-describedby="errors[`tests.${testIndex}.case_name`] ? `test-${testIndex}-name-error` : undefined"
              @input="updateScenario(testIndex, { case_name: ($event.target as HTMLInputElement).value })"
            />
            <span v-if="errors[`tests.${testIndex}.case_name`]" :id="`test-${testIndex}-name-error`" class="rule-field__error">{{ errors[`tests.${testIndex}.case_name`] }}</span>
          </div>
          <Chip v-if="resultFor(test.case_name)" :tone="resultFor(test.case_name)?.passed ? 'allow' : 'block'">
            {{ resultFor(test.case_name)?.passed ? 'Passed' : 'Failed' }}
          </Chip>
          <Btn variant="ghost" size="sm" :aria-label="`Remove ${test.case_name || `scenario ${testIndex + 1}`}`" @click="removeScenario(testIndex)">Remove</Btn>
        </header>

        <div class="rule-test-columns">
          <fieldset>
            <legend>Given inputs</legend>
            <div v-for="input in inputs" :key="input.input_name" class="rule-test-value">
              <div class="rule-test-value__head">
                <strong>{{ input.label || input.input_name }}</strong>
                <span class="mono">{{ input.data_type }}{{ input.cardinality === 'Many' ? '[]' : '' }} · {{ input.required ? 'required' : 'optional' }} · {{ input.nullable ? 'nullable' : 'non-null' }}</span>
              </div>
              <div class="rule-field">
                <label :for="`test-${testIndex}-input-${input.input_name}-mode`">Value state</label>
                <ChoiceSelect
                  :id="`test-${testIndex}-input-${input.input_name}-mode`"
                  :model-value="valueMode(test.inputs, input.input_name)"
                  :options="modeOptions(input, 'inputs')"
                  :allow-empty="false"
                  :invalid="Boolean(errors[errorPath(testIndex, 'inputs', input.input_name)])"
                  :described-by="errors[errorPath(testIndex, 'inputs', input.input_name)] ? `test-${testIndex}-input-${input.input_name}-error` : undefined"
                  @update:model-value="setValueMode(testIndex, 'inputs', input.input_name, $event, input)"
                />
              </div>
              <div v-if="valueMode(test.inputs, input.input_name) === 'value'" class="rule-field">
                <label :for="`test-${testIndex}-input-${input.input_name}`">Value</label>
                <ChoiceSelect
                  v-if="input.data_type === 'boolean' && input.cardinality !== 'Many'"
                  :id="`test-${testIndex}-input-${input.input_name}`"
                  :model-value="formatValue(test.inputs[input.input_name])"
                  :options="[{ value: 'true', label: 'True' }, { value: 'false', label: 'False' }]"
                  :allow-empty="false"
                  :invalid="Boolean(errors[errorPath(testIndex, 'inputs', input.input_name)])"
                  :described-by="errors[errorPath(testIndex, 'inputs', input.input_name)] ? `test-${testIndex}-input-${input.input_name}-error` : undefined"
                  @update:model-value="updateValue(testIndex, 'inputs', input.input_name, $event, input)"
                />
                <textarea
                  v-else-if="input.cardinality === 'Many'"
                  :id="`test-${testIndex}-input-${input.input_name}`"
                  class="rule-textarea rule-textarea--compact mono"
                  :value="formatValue(test.inputs[input.input_name])"
                  placeholder="[]"
                  :aria-invalid="Boolean(errors[errorPath(testIndex, 'inputs', input.input_name)]) || undefined"
                  :aria-describedby="errors[errorPath(testIndex, 'inputs', input.input_name)] ? `test-${testIndex}-input-${input.input_name}-error` : undefined"
                  @input="updateValue(testIndex, 'inputs', input.input_name, ($event.target as HTMLTextAreaElement).value, input)"
                />
                <input
                  v-else
                  :id="`test-${testIndex}-input-${input.input_name}`"
                  class="rule-input"
                  :value="formatValue(test.inputs[input.input_name])"
                  :type="input.data_type === 'date' ? 'date' : 'text'"
                  :inputmode="input.data_type === 'number' ? 'decimal' : undefined"
                  :aria-invalid="Boolean(errors[errorPath(testIndex, 'inputs', input.input_name)]) || undefined"
                  :aria-describedby="errors[errorPath(testIndex, 'inputs', input.input_name)] ? `test-${testIndex}-input-${input.input_name}-error` : undefined"
                  @input="updateValue(testIndex, 'inputs', input.input_name, ($event.target as HTMLInputElement).value, input)"
                />
              </div>
              <p v-else class="rule-field__hint">{{ modeExplanation(valueMode(test.inputs, input.input_name)) }}</p>
              <span v-if="errors[errorPath(testIndex, 'inputs', input.input_name)]" :id="`test-${testIndex}-input-${input.input_name}-error`" class="rule-field__error">{{ errors[errorPath(testIndex, 'inputs', input.input_name)] }}</span>
            </div>
          </fieldset>

          <fieldset>
            <legend>Expect outputs</legend>
            <div v-for="output in outputs" :key="output.output_name" class="rule-test-value">
              <div class="rule-test-value__head">
                <strong>{{ output.label || output.output_name }}</strong>
                <span class="mono">{{ output.data_type }}{{ output.cardinality === 'Many' ? '[]' : '' }} · {{ output.nullable ? 'nullable' : 'non-null' }}</span>
              </div>
              <div class="rule-field">
                <label :for="`test-${testIndex}-output-${output.output_name}-mode`">Value state</label>
                <ChoiceSelect
                  :id="`test-${testIndex}-output-${output.output_name}-mode`"
                  :model-value="valueMode(test.expected, output.output_name)"
                  :options="modeOptions(output, 'expected')"
                  :allow-empty="false"
                  :invalid="Boolean(errors[errorPath(testIndex, 'expected', output.output_name)])"
                  :described-by="errors[errorPath(testIndex, 'expected', output.output_name)] ? `test-${testIndex}-output-${output.output_name}-error` : undefined"
                  @update:model-value="setValueMode(testIndex, 'expected', output.output_name, $event, output)"
                />
              </div>
              <div v-if="valueMode(test.expected, output.output_name) === 'value'" class="rule-field">
                <label :for="`test-${testIndex}-output-${output.output_name}`">Expected value</label>
                <ChoiceSelect
                  v-if="output.data_type === 'boolean' && output.cardinality !== 'Many'"
                  :id="`test-${testIndex}-output-${output.output_name}`"
                  :model-value="formatValue(test.expected[output.output_name])"
                  :options="[{ value: 'true', label: 'True' }, { value: 'false', label: 'False' }]"
                  :allow-empty="false"
                  :invalid="Boolean(errors[errorPath(testIndex, 'expected', output.output_name)])"
                  :described-by="errors[errorPath(testIndex, 'expected', output.output_name)] ? `test-${testIndex}-output-${output.output_name}-error` : undefined"
                  @update:model-value="updateValue(testIndex, 'expected', output.output_name, $event, output)"
                />
                <textarea
                  v-else-if="output.cardinality === 'Many'"
                  :id="`test-${testIndex}-output-${output.output_name}`"
                  class="rule-textarea rule-textarea--compact mono"
                  :value="formatValue(test.expected[output.output_name])"
                  placeholder="[]"
                  :aria-invalid="Boolean(errors[errorPath(testIndex, 'expected', output.output_name)]) || undefined"
                  :aria-describedby="errors[errorPath(testIndex, 'expected', output.output_name)] ? `test-${testIndex}-output-${output.output_name}-error` : undefined"
                  @input="updateValue(testIndex, 'expected', output.output_name, ($event.target as HTMLTextAreaElement).value, output)"
                />
                <input
                  v-else
                  :id="`test-${testIndex}-output-${output.output_name}`"
                  class="rule-input"
                  :value="formatValue(test.expected[output.output_name])"
                  :type="output.data_type === 'date' ? 'date' : 'text'"
                  :inputmode="output.data_type === 'number' ? 'decimal' : undefined"
                  :aria-invalid="Boolean(errors[errorPath(testIndex, 'expected', output.output_name)]) || undefined"
                  :aria-describedby="errors[errorPath(testIndex, 'expected', output.output_name)] ? `test-${testIndex}-output-${output.output_name}-error` : undefined"
                  @input="updateValue(testIndex, 'expected', output.output_name, ($event.target as HTMLInputElement).value, output)"
                />
              </div>
              <p v-else class="rule-field__hint">{{ modeExplanation(valueMode(test.expected, output.output_name)) }}</p>
              <span v-if="errors[errorPath(testIndex, 'expected', output.output_name)]" :id="`test-${testIndex}-output-${output.output_name}-error`" class="rule-field__error">{{ errors[errorPath(testIndex, 'expected', output.output_name)] }}</span>
            </div>
          </fieldset>
        </div>

        <div v-if="resultFor(test.case_name) && !resultFor(test.case_name)?.passed" class="rule-test-failure" role="alert">
          <strong>{{ resultFor(test.case_name)?.error || 'Expected and actual values differ.' }}</strong>
          <span>Expected {{ JSON.stringify(resultFor(test.case_name)?.expected) }}</span>
          <span>Actual {{ JSON.stringify(resultFor(test.case_name)?.actual) }}</span>
        </div>
      </article>
    </div>
    <button v-else type="button" class="rule-empty-action" @click="addScenario">Add the first executable scenario</button>
  </div>
</template>
