<script setup lang="ts">
import ChoiceSelect from '../ui/ChoiceSelect.vue'
import Btn from '../ui/Btn.vue'
import type { RuleInputContract, RuleOutputContract } from '../../lib/dataPlatformApi'

const props = withDefaults(defineProps<{
  inputs: RuleInputContract[]
  outputs: RuleOutputContract[]
  dataTypes: string[]
  errors?: Record<string, string>
}>(), { errors: () => ({}) })

const emit = defineEmits<{
  'update:inputs': [value: RuleInputContract[]]
  'update:outputs': [value: RuleOutputContract[]]
}>()

const cardinalityOptions = [
  { value: 'One', label: 'One value' },
  { value: 'Many', label: 'Many values' },
]

function typeOptions() {
  return (props.dataTypes.length ? props.dataTypes : ['string', 'number', 'boolean', 'date', 'date and time'])
    .map((value) => ({ value, label: value }))
}

function addInput() {
  emit('update:inputs', [...props.inputs, {
    input_name: '',
    label: '',
    data_type: props.dataTypes[0] || 'string',
    cardinality: 'One',
    required: true,
    nullable: false,
    description: '',
  }])
}

function addOutput() {
  emit('update:outputs', [...props.outputs, {
    output_name: '',
    label: '',
    data_type: props.dataTypes[0] || 'string',
    cardinality: 'One',
    nullable: false,
    expression: '',
    description: '',
  }])
}

function updateInput(index: number, patch: Partial<RuleInputContract>) {
  emit('update:inputs', props.inputs.map((item, current) => current === index ? { ...item, ...patch } : item))
}

function updateOutput(index: number, patch: Partial<RuleOutputContract>) {
  emit('update:outputs', props.outputs.map((item, current) => current === index ? { ...item, ...patch } : item))
}

function removeInput(index: number) {
  emit('update:inputs', props.inputs.filter((_, current) => current !== index))
}

function removeOutput(index: number) {
  emit('update:outputs', props.outputs.filter((_, current) => current !== index))
}
</script>

<template>
  <div class="rule-contract-editor">
    <section aria-labelledby="rule-input-contract-heading">
      <header class="rule-editor-head">
        <div>
          <h3 id="rule-input-contract-heading" tabindex="-1">Inputs</h3>
          <p>Names and types are stable. Applications bind data only after this rule is published.</p>
        </div>
        <Btn size="sm" @click="addInput">Add input</Btn>
      </header>

      <div v-if="inputs.length" class="rule-contract-rows">
        <article v-for="(input, index) in inputs" :key="index" class="rule-contract-row">
          <div class="rule-field">
            <label :for="`rule-input-${index}-name`">Machine name</label>
            <input
              :id="`rule-input-${index}-name`"
              class="rule-input mono"
              :value="input.input_name"
              placeholder="qualifying_amount"
              :aria-invalid="Boolean(errors[`inputs.${index}.input_name`]) || undefined"
              :aria-describedby="errors[`inputs.${index}.input_name`] ? `rule-input-${index}-name-error` : undefined"
              @input="updateInput(index, { input_name: ($event.target as HTMLInputElement).value })"
            />
            <span v-if="errors[`inputs.${index}.input_name`]" :id="`rule-input-${index}-name-error`" class="rule-field__error">{{ errors[`inputs.${index}.input_name`] }}</span>
          </div>
          <div class="rule-field">
            <label :for="`rule-input-${index}-label`">Label</label>
            <input
              :id="`rule-input-${index}-label`"
              class="rule-input"
              :value="input.label"
              placeholder="Qualifying amount"
              :aria-invalid="Boolean(errors[`inputs.${index}.label`]) || undefined"
              :aria-describedby="errors[`inputs.${index}.label`] ? `rule-input-${index}-label-error` : undefined"
              @input="updateInput(index, { label: ($event.target as HTMLInputElement).value })"
            />
            <span v-if="errors[`inputs.${index}.label`]" :id="`rule-input-${index}-label-error`" class="rule-field__error">{{ errors[`inputs.${index}.label`] }}</span>
          </div>
          <div class="rule-field">
            <label :for="`rule-input-${index}-type`">Data type</label>
            <ChoiceSelect
              :id="`rule-input-${index}-type`"
              :model-value="String(input.data_type)"
              :options="typeOptions()"
              :allow-empty="false"
              :invalid="Boolean(errors[`inputs.${index}.data_type`])"
              :described-by="errors[`inputs.${index}.data_type`] ? `rule-input-${index}-type-error` : undefined"
              @update:model-value="updateInput(index, { data_type: $event })"
            />
            <span v-if="errors[`inputs.${index}.data_type`]" :id="`rule-input-${index}-type-error`" class="rule-field__error">{{ errors[`inputs.${index}.data_type`] }}</span>
          </div>
          <div class="rule-field">
            <label :for="`rule-input-${index}-cardinality`">Cardinality</label>
            <ChoiceSelect
              :id="`rule-input-${index}-cardinality`"
              :model-value="input.cardinality || ''"
              :options="cardinalityOptions"
              placeholder="Choose cardinality"
              :invalid="Boolean(errors[`inputs.${index}.cardinality`])"
              :described-by="errors[`inputs.${index}.cardinality`] ? `rule-input-${index}-cardinality-error` : undefined"
              @update:model-value="updateInput(index, { cardinality: $event as 'One' | 'Many' })"
            />
            <span v-if="errors[`inputs.${index}.cardinality`]" :id="`rule-input-${index}-cardinality-error`" class="rule-field__error">{{ errors[`inputs.${index}.cardinality`] }}</span>
          </div>
          <label class="rule-check">
            <input type="checkbox" :checked="Boolean(input.required)" @change="updateInput(index, { required: ($event.target as HTMLInputElement).checked })" />
            Required
          </label>
          <label class="rule-check">
            <input type="checkbox" :checked="Boolean(input.nullable)" @change="updateInput(index, { nullable: ($event.target as HTMLInputElement).checked })" />
            Nullable
          </label>
          <Btn variant="ghost" size="sm" :aria-label="`Remove input ${input.label || index + 1}`" @click="removeInput(index)">Remove</Btn>
        </article>
      </div>
      <button v-else type="button" class="rule-empty-action" @click="addInput">Add the first typed input</button>
    </section>

    <section aria-labelledby="rule-output-contract-heading">
      <header class="rule-editor-head">
        <div>
          <h3 id="rule-output-contract-heading" tabindex="-1">Output</h3>
          <p>Declare one or more named outputs. Every consumer pins the complete ordered contract and checksum.</p>
        </div>
        <Btn size="sm" @click="addOutput">Add output</Btn>
      </header>

      <div v-if="outputs.length" class="rule-contract-rows">
        <article v-for="(output, index) in outputs" :key="index" class="rule-contract-row rule-contract-row--output">
          <div class="rule-field">
            <label :for="`rule-output-${index}-name`">Machine name</label>
            <input
              :id="`rule-output-${index}-name`"
              class="rule-input mono"
              :value="output.output_name"
              placeholder="eligible"
              :aria-invalid="Boolean(errors[`outputs.${index}.output_name`]) || undefined"
              :aria-describedby="errors[`outputs.${index}.output_name`] ? `rule-output-${index}-name-error` : undefined"
              @input="updateOutput(index, { output_name: ($event.target as HTMLInputElement).value })"
            />
            <span v-if="errors[`outputs.${index}.output_name`]" :id="`rule-output-${index}-name-error`" class="rule-field__error">{{ errors[`outputs.${index}.output_name`] }}</span>
          </div>
          <div class="rule-field">
            <label :for="`rule-output-${index}-label`">Label</label>
            <input
              :id="`rule-output-${index}-label`"
              class="rule-input"
              :value="output.label"
              placeholder="Eligible"
              :aria-invalid="Boolean(errors[`outputs.${index}.label`]) || undefined"
              :aria-describedby="errors[`outputs.${index}.label`] ? `rule-output-${index}-label-error` : undefined"
              @input="updateOutput(index, { label: ($event.target as HTMLInputElement).value })"
            />
            <span v-if="errors[`outputs.${index}.label`]" :id="`rule-output-${index}-label-error`" class="rule-field__error">{{ errors[`outputs.${index}.label`] }}</span>
          </div>
          <div class="rule-field">
            <label :for="`rule-output-${index}-type`">Data type</label>
            <ChoiceSelect
              :id="`rule-output-${index}-type`"
              :model-value="String(output.data_type)"
              :options="typeOptions()"
              :allow-empty="false"
              :invalid="Boolean(errors[`outputs.${index}.data_type`])"
              :described-by="errors[`outputs.${index}.data_type`] ? `rule-output-${index}-type-error` : undefined"
              @update:model-value="updateOutput(index, { data_type: $event })"
            />
            <span v-if="errors[`outputs.${index}.data_type`]" :id="`rule-output-${index}-type-error`" class="rule-field__error">{{ errors[`outputs.${index}.data_type`] }}</span>
          </div>
          <div class="rule-field">
            <label :for="`rule-output-${index}-cardinality`">Cardinality</label>
            <ChoiceSelect
              :id="`rule-output-${index}-cardinality`"
              :model-value="output.cardinality || ''"
              :options="cardinalityOptions"
              placeholder="Choose cardinality"
              :invalid="Boolean(errors[`outputs.${index}.cardinality`])"
              :described-by="errors[`outputs.${index}.cardinality`] ? `rule-output-${index}-cardinality-error` : undefined"
              @update:model-value="updateOutput(index, { cardinality: $event as 'One' | 'Many' })"
            />
            <span v-if="errors[`outputs.${index}.cardinality`]" :id="`rule-output-${index}-cardinality-error`" class="rule-field__error">{{ errors[`outputs.${index}.cardinality`] }}</span>
          </div>
          <label class="rule-check">
            <input type="checkbox" :checked="Boolean(output.nullable)" @change="updateOutput(index, { nullable: ($event.target as HTMLInputElement).checked })" />
            Nullable
          </label>
          <Btn variant="ghost" size="sm" :aria-label="`Remove output ${output.label || index + 1}`" @click="removeOutput(index)">Remove</Btn>
        </article>
      </div>
      <button v-else type="button" class="rule-empty-action" @click="addOutput">Add the first typed output</button>
    </section>
  </div>
</template>
