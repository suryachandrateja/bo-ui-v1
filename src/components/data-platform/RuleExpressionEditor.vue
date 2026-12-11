<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import Btn from '../ui/Btn.vue'
import ChoiceSelect from '../ui/ChoiceSelect.vue'
import type {
  RuleEngineMetadata,
  RuleEvaluation,
  RuleInputContract,
  RuleKind,
  RuleOutputContract,
  RuleTraceEntry,
} from '../../lib/dataPlatformApi'

const props = withDefaults(defineProps<{
  modelValue: string
  kind: RuleKind | string
  inputs: RuleInputContract[]
  outputs: RuleOutputContract[]
  engine?: RuleEngineMetadata | null
  evaluation?: RuleEvaluation | null
  loading?: boolean
  error?: string
  fieldError?: string
  invalid?: boolean
  idPrefix?: string
  guidedAvailable?: boolean
  showEvaluator?: boolean
}>(), { idPrefix: 'rule', guidedAvailable: true, showEvaluator: true })

const emit = defineEmits<{
  'update:modelValue': [value: string]
  evaluate: [inputs: Record<string, unknown>]
}>()

const mode = ref<'guided' | 'advanced'>('guided')
const conditionInput = ref('')
const operator = ref('>=')
const comparison = ref('')
const thenValue = ref('true')
const elseValue = ref('false')
const aggregate = ref('sum')
const aggregateInput = ref('')
const sampleValues = reactive<Record<string, string>>({})
const sampleModes = reactive<Record<string, 'value' | 'empty' | 'null' | 'omit'>>({})

const inputOptions = computed(() => props.inputs.map((input) => ({
  value: input.input_name,
  label: `${input.label || input.input_name} · ${input.data_type}${input.cardinality === 'Many' ? '[]' : ''}`,
})))
const operatorOptions = [
  { value: '>=', label: 'is at least (≥)' },
  { value: '>', label: 'is greater than (>)' },
  { value: '<=', label: 'is at most (≤)' },
  { value: '<', label: 'is less than (<)' },
  { value: '=', label: 'equals (=)' },
  { value: '!=', label: 'does not equal (≠)' },
]
const aggregateOptions = [
  { value: 'sum', label: 'Sum' },
]
const isDecision = computed(() => props.kind === 'Rule')
const declaredEngine = computed(() => Boolean((props.engine?.evaluator || props.engine?.id) && (props.engine?.language_profile || props.engine?.profile)))
const engineTitle = computed(() => declaredEngine.value
  ? `${props.engine?.evaluator || props.engine?.id} · ${props.engine?.language_profile || props.engine?.profile}`
  : 'Runtime profile not declared')

watch(() => props.inputs, (inputs) => {
  if (!inputs.some((input) => input.input_name === conditionInput.value)) conditionInput.value = inputs[0]?.input_name || ''
  if (!inputs.some((input) => input.input_name === aggregateInput.value)) aggregateInput.value = inputs[0]?.input_name || ''
  for (const input of inputs) {
    if (!(input.input_name in sampleValues)) sampleValues[input.input_name] = sampleDefault(input)
    if (!(input.input_name in sampleModes)) sampleModes[input.input_name] = input.required ? 'value' : 'omit'
  }
}, { immediate: true, deep: true })
watch(() => props.guidedAvailable, (available) => {
  if (!available) mode.value = 'advanced'
}, { immediate: true })

function inputContract(name: string) {
  return props.inputs.find((input) => input.input_name === name)
}

function feelLiteral(value: string, input?: RuleInputContract) {
  const trimmed = value.trim()
  if (!trimmed) return 'null'
  if (input?.cardinality === 'Many') return trimmed
  if (input?.data_type === 'number' || input?.data_type === 'boolean') return trimmed
  return `"${trimmed.replaceAll('\\', '\\\\').replaceAll('"', '\\"')}"`
}

function applyGuidedExpression() {
  if (isDecision.value) {
    const contract = inputContract(conditionInput.value)
    const compare = feelLiteral(comparison.value, contract)
    const outputType = props.outputs[0]?.data_type
    const outputContract = outputType ? ({ data_type: outputType, cardinality: props.outputs[0]?.cardinality } as RuleInputContract) : undefined
    emit('update:modelValue', `if ${conditionInput.value || 'input'} ${operator.value} ${compare} then ${feelLiteral(thenValue.value, outputContract)} else ${feelLiteral(elseValue.value, outputContract)}`)
  } else {
    emit('update:modelValue', `${aggregate.value}(${aggregateInput.value || 'values'})`)
  }
}

function parseValue(raw: string, input: RuleInputContract): unknown {
  const value = input.data_type === 'string' ? raw : raw.trim()
  if (input.cardinality === 'Many') {
    try { return JSON.parse(value) } catch { return value }
  }
  if (input.data_type === 'number') {
    const parsed = Number(value)
    return Number.isFinite(parsed) ? parsed : value
  }
  if (input.data_type === 'boolean') return value === 'true'
  return value
}

function evaluate() {
  emit('evaluate', Object.fromEntries(props.inputs.flatMap((input) => {
    const selected = sampleModes[input.input_name]
    if (selected === 'omit') return []
    if (selected === 'null') return [[input.input_name, null]]
    if (selected === 'empty') return [[input.input_name, '']]
    return [[input.input_name, parseValue(sampleValues[input.input_name] || '', input)]]
  })))
}

function sampleDefault(input: RuleInputContract) {
  if (input.cardinality === 'Many') return '[]'
  if (input.data_type === 'number') return '0'
  if (input.data_type === 'boolean') return 'false'
  if (input.data_type === 'date') return '2026-01-01'
  if (input.data_type === 'date and time') return '2026-01-01T00:00:00Z'
  return 'example'
}

function sampleModeOptions(input: RuleInputContract) {
  const options = [{ value: 'value', label: 'Concrete value' }]
  if (input.data_type === 'string' && input.cardinality !== 'Many') options.push({ value: 'empty', label: 'Empty string' })
  if (input.nullable) options.push({ value: 'null', label: 'Explicit null' })
  if (!input.required) options.push({ value: 'omit', label: 'Omit optional input' })
  return options
}

function traceLabel(entry: RuleTraceEntry | string) {
  if (typeof entry === 'string') return entry
  return [entry.step, entry.expression, entry.detail].filter(Boolean).join(' · ') || 'Evaluation step'
}
</script>

<template>
  <div class="rule-logic-editor">
    <div class="rule-runtime" :class="{ 'rule-runtime--blocked': !declaredEngine }">
      <span class="rule-runtime__mark" aria-hidden="true">{{ declaredEngine ? 'A' : '!' }}</span>
      <div>
        <strong>{{ engineTitle }}</strong>
        <p v-if="declaredEngine && engine?.authoring_only">Authoring-only evaluator. Results validate this draft; they do not claim production or Ask execution readiness.</p>
        <p v-else-if="declaredEngine">Backend-declared authoring runtime. Unsupported expressions must fail explicitly.</p>
        <p v-else>Legacy or external-only rule. Evaluation stays disabled until the backend declares an evaluator and language profile.</p>
      </div>
    </div>

    <div class="rule-mode-switch" aria-label="Expression authoring mode">
      <button type="button" :aria-pressed="mode === 'guided'" :disabled="!guidedAvailable" :title="guidedAvailable ? undefined : 'Guided authoring is available only when the Rule has one output.'" @click="mode = 'guided'">{{ guidedAvailable ? 'Guided' : 'Guided · single output only' }}</button>
      <button type="button" :aria-pressed="mode === 'advanced'" @click="mode = 'advanced'">Advanced FEEL</button>
    </div>

    <section v-if="mode === 'guided'" class="rule-guided" aria-labelledby="guided-expression-heading">
      <div class="rule-editor-head">
        <div>
          <h3 id="guided-expression-heading">{{ isDecision ? 'Build a decision' : 'Build a calculation' }}</h3>
          <p>The helper writes readable FEEL into the governed expression below. You can refine it in Advanced mode.</p>
        </div>
      </div>

      <div v-if="isDecision" class="rule-guided-grid">
        <div class="rule-field">
          <label :for="`${idPrefix}-guided-input`">When input</label>
          <ChoiceSelect :id="`${idPrefix}-guided-input`" v-model="conditionInput" :options="inputOptions" placeholder="Choose input" />
        </div>
        <div class="rule-field">
          <label :for="`${idPrefix}-guided-operator`">Condition</label>
          <ChoiceSelect :id="`${idPrefix}-guided-operator`" v-model="operator" :options="operatorOptions" :allow-empty="false" />
        </div>
        <div class="rule-field">
          <label :for="`${idPrefix}-guided-comparison`">Comparison value</label>
          <input :id="`${idPrefix}-guided-comparison`" v-model="comparison" class="rule-input" placeholder="1000" />
        </div>
        <div class="rule-field">
          <label :for="`${idPrefix}-guided-then`">Then return</label>
          <input :id="`${idPrefix}-guided-then`" v-model="thenValue" class="rule-input" placeholder="true" />
        </div>
        <div class="rule-field">
          <label :for="`${idPrefix}-guided-else`">Otherwise return</label>
          <input :id="`${idPrefix}-guided-else`" v-model="elseValue" class="rule-input" placeholder="false" />
        </div>
      </div>
      <div v-else class="rule-guided-grid rule-guided-grid--calculation">
        <div class="rule-field">
          <label :for="`${idPrefix}-guided-aggregate`">Operation</label>
          <ChoiceSelect :id="`${idPrefix}-guided-aggregate`" v-model="aggregate" :options="aggregateOptions" :allow-empty="false" />
        </div>
        <div class="rule-field">
          <label :for="`${idPrefix}-guided-aggregate-input`">Input collection</label>
          <ChoiceSelect :id="`${idPrefix}-guided-aggregate-input`" v-model="aggregateInput" :options="inputOptions" placeholder="Choose input" />
        </div>
      </div>
      <Btn size="sm" :disabled="!inputs.length" @click="applyGuidedExpression">Use this expression</Btn>
    </section>

    <div class="rule-field">
      <label :for="`${idPrefix}-feel-expression`">Governed FEEL expression</label>
      <textarea
        :id="`${idPrefix}-feel-expression`"
        class="rule-textarea rule-expression-input mono"
        :value="modelValue"
        :aria-invalid="invalid || undefined"
        :aria-describedby="fieldError ? `${idPrefix}-feel-help ${idPrefix}-feel-error` : `${idPrefix}-feel-help`"
        spellcheck="false"
        placeholder="if qualifying_amount >= 1000 then true else false"
        @input="emit('update:modelValue', ($event.target as HTMLTextAreaElement).value)"
      />
      <p :id="`${idPrefix}-feel-help`" class="rule-field__hint">Readable FEEL only. Full DMN conformance is not implied; backend validation is authoritative.</p>
      <span v-if="fieldError" :id="`${idPrefix}-feel-error`" class="rule-field__error">{{ fieldError }}</span>
    </div>

    <section v-if="showEvaluator" class="rule-evaluator" :aria-labelledby="`${idPrefix}-evaluator-heading`">
      <header class="rule-editor-head">
        <div>
          <h3 :id="`${idPrefix}-evaluator-heading`">Try the complete draft</h3>
          <p>Enter synthetic values. Nothing here reads source data or creates an application mapping.</p>
        </div>
        <Btn size="sm" :loading="loading" :disabled="!declaredEngine || !modelValue.trim()" @click="evaluate">Evaluate draft</Btn>
      </header>
      <div class="rule-sample-grid">
        <div v-for="input in inputs" :key="input.input_name" class="rule-test-value">
          <div class="rule-test-value__head"><strong>{{ input.label || input.input_name }}</strong><span class="mono">{{ input.data_type }}{{ input.cardinality === 'Many' ? '[]' : '' }} · {{ input.required ? 'required' : 'optional' }} · {{ input.nullable ? 'nullable' : 'non-null' }}</span></div>
          <div class="rule-field"><label :for="`sample-${input.input_name}-mode`">Value state</label><ChoiceSelect :id="`sample-${input.input_name}-mode`" v-model="sampleModes[input.input_name]" :options="sampleModeOptions(input)" :allow-empty="false" /></div>
          <div v-if="sampleModes[input.input_name] === 'value'" class="rule-field">
          <label :for="`sample-${input.input_name}`">Value</label>
          <textarea
            v-if="input.cardinality === 'Many'"
            :id="`sample-${input.input_name}`"
            v-model="sampleValues[input.input_name]"
            class="rule-textarea rule-textarea--compact mono"
            placeholder="[100, 250, 650]"
          />
          <ChoiceSelect
            v-else-if="input.data_type === 'boolean'"
            :id="`sample-${input.input_name}`"
            v-model="sampleValues[input.input_name]"
            :options="[{ value: 'true', label: 'True' }, { value: 'false', label: 'False' }]"
            placeholder="Choose value"
          />
          <input
            v-else
            :id="`sample-${input.input_name}`"
            v-model="sampleValues[input.input_name]"
            class="rule-input"
            :type="input.data_type === 'date' ? 'date' : 'text'"
            :inputmode="input.data_type === 'number' ? 'decimal' : undefined"
          />
          </div>
          <p v-else class="rule-field__hint">{{ sampleModes[input.input_name] === 'empty' ? 'Present with a zero-length string.' : sampleModes[input.input_name] === 'null' ? 'Present with an explicit null.' : 'Optional key omitted.' }}</p>
        </div>
      </div>
      <p v-if="error" class="rule-status rule-status--error" role="alert">{{ error }}</p>
      <div v-if="evaluation" class="rule-evaluation-result" aria-live="polite">
        <div>
          <p class="eyebrow">Outputs</p>
          <pre class="rule-expression">{{ JSON.stringify(evaluation.outputs, null, 2) }}</pre>
        </div>
        <div v-if="evaluation.errors?.length">
          <p class="eyebrow">Unsupported or invalid</p>
          <ul class="rule-inline-errors">
            <li v-for="(item, index) in evaluation.errors" :key="index">{{ typeof item === 'string' ? item : item.message }}</li>
          </ul>
        </div>
        <ol v-if="evaluation.trace?.length" class="rule-trace">
          <li v-for="(entry, index) in evaluation.trace" :key="index">
            <span>{{ index + 1 }}</span>
            <div><strong>{{ traceLabel(entry) }}</strong><pre v-if="typeof entry !== 'string' && 'value' in entry">{{ JSON.stringify(entry.value) }}</pre></div>
          </li>
        </ol>
      </div>
    </section>
  </div>
</template>
