<script setup lang="ts">
import { computed } from 'vue'

import type { ContractField } from '../../lib/api'
import ChoiceSelect from '../ui/ChoiceSelect.vue'
import LinkedRecordSelect from './LinkedRecordSelect.vue'

const props = withDefaults(
  defineProps<{
    field: ContractField
    modelValue: unknown
    controlId: string
    describedBy?: string
    invalid?: boolean
  }>(),
  { describedBy: undefined, invalid: false },
)

const emit = defineEmits<{ 'update:modelValue': [value: unknown] }>()

const options = computed(() =>
  String(props.field.options ?? '')
    .replace(/,/g, '\n')
    .split('\n')
    .map((option) => option.trim())
    .filter(Boolean),
)

const choiceOptions = computed(() =>
  options.value.map((option) => ({ label: option, value: option })),
)

const inputType = computed(() => {
  if (props.field.data_type === 'Date') return 'date'
  if (props.field.data_type === 'Datetime') return 'datetime-local'
  if (['Currency', 'Float', 'Int', 'Percent'].includes(props.field.data_type)) return 'number'
  return 'text'
})

const step = computed(() => {
  if (props.field.data_type === 'Int') return '1'
  if (['Currency', 'Float', 'Percent'].includes(props.field.data_type)) return 'any'
  return undefined
})

function textValue(event: Event) {
  emit('update:modelValue', (event.target as HTMLInputElement | HTMLTextAreaElement).value)
}

function checkedValue(event: Event) {
  emit('update:modelValue', (event.target as HTMLInputElement).checked)
}
</script>

<template>
  <label v-if="field.data_type === 'Check'" class="check-control" :for="controlId">
    <input
      :id="controlId"
      type="checkbox"
      :checked="Boolean(modelValue)"
      :aria-describedby="describedBy"
      :aria-invalid="invalid || undefined"
      @change="checkedValue"
    />
    <span>Yes</span>
  </label>

  <ChoiceSelect
    v-else-if="field.data_type === 'Select'"
    :id="controlId"
    :model-value="String(modelValue ?? '')"
    :options="choiceOptions"
    :described-by="describedBy"
    :invalid="invalid"
    :required="field.required"
    @update:model-value="emit('update:modelValue', $event)"
  />

  <LinkedRecordSelect
    v-else-if="field.data_type === 'Link' || field.data_type === 'User'"
    :id="controlId"
    :model-value="String(modelValue ?? '')"
    :target-doctype="field.data_type === 'User' ? 'User' : String(field.options ?? '')"
    :described-by="describedBy"
    :invalid="invalid"
    :required="field.required"
    @update:model-value="emit('update:modelValue', $event)"
  />

  <textarea
    v-else-if="['Small Text', 'Long Text', 'JSON'].includes(field.data_type)"
    :id="controlId"
    class="field-control field-control--area"
    :class="{ 'field-control--code': field.data_type === 'JSON' }"
    :rows="field.data_type === 'Long Text' ? 5 : 3"
    :value="String(modelValue ?? '')"
    :aria-describedby="describedBy"
    :aria-invalid="invalid || undefined"
    @input="textValue"
  />

  <input
    v-else
    :id="controlId"
    class="field-control"
    :type="inputType"
    :step="step"
    :inputmode="inputType === 'number' ? 'decimal' : undefined"
    :value="String(modelValue ?? '')"
    :aria-describedby="describedBy"
    :aria-invalid="invalid || undefined"
    autocomplete="off"
    @input="textValue"
  />
</template>

<style scoped>
.field-control {
  width: 100%;
  min-height: 42px;
  padding: 9px 11px;
  border: 1px solid var(--rule-strong);
  border-radius: var(--radius);
  background: var(--ground);
  color: var(--ink);
  font-size: 13px;
  transition: border-color var(--duration) var(--ease), box-shadow var(--duration) var(--ease);
}

.field-control:hover { border-color: color-mix(in srgb, var(--rule-strong) 70%, var(--ink)); }
.field-control:focus {
  border-color: var(--focus);
  box-shadow: 0 0 0 2px color-mix(in srgb, var(--focus) 14%, transparent);
  outline: 0;
}

.field-control[aria-invalid='true'] {
  border-color: var(--block);
  box-shadow: 0 0 0 2px color-mix(in srgb, var(--block) 12%, transparent);
}

.field-control--area { resize: vertical; }
.field-control--code { font-family: var(--font-mono); font-size: 12px; }

.check-control {
  display: flex;
  align-items: center;
  gap: 9px;
  width: fit-content;
  min-height: 42px;
  color: var(--ink-soft);
  font-size: 13px;
}

.check-control input {
  width: 18px;
  height: 18px;
  margin: 0;
  accent-color: var(--accent);
}
</style>
