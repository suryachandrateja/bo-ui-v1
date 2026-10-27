<script setup lang="ts">
import { computed } from 'vue'
import {
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectItemIndicator,
  SelectItemText,
  SelectLabel,
  SelectPortal,
  SelectRoot,
  SelectTrigger,
  SelectValue,
  SelectViewport,
} from 'reka-ui'

type ChoiceOption = {
  value: string
  label: string
  group?: string
  disabled?: boolean
}

const EMPTY_VALUE = '__choice_select_empty__'

const props = withDefaults(
  defineProps<{
    modelValue: string
    options: ChoiceOption[]
    id?: string
    name?: string
    placeholder?: string
    describedBy?: string
    invalid?: boolean
    disabled?: boolean
    required?: boolean
    allowEmpty?: boolean
    compact?: boolean
    portalTarget?: string | HTMLElement
  }>(),
  {
    id: undefined,
    name: undefined,
    placeholder: 'Select an option',
    describedBy: undefined,
    invalid: false,
    disabled: false,
    required: false,
    allowEmpty: true,
    compact: false,
    portalTarget: 'body',
  },
)

const emit = defineEmits<{ 'update:modelValue': [value: string] }>()

const internalValue = computed<string | undefined>({
  get: () => (props.modelValue === '' && props.allowEmpty ? EMPTY_VALUE : props.modelValue || undefined),
  set: (value) => emit('update:modelValue', value === EMPTY_VALUE ? '' : String(value ?? '')),
})

const groupedOptions = computed(() => {
  const groups = new Map<string, ChoiceOption[]>()
  const options = props.allowEmpty
    ? [{ value: EMPTY_VALUE, label: props.placeholder }, ...props.options]
    : props.options

  for (const option of options) {
    const group = option.group || ''
    if (!groups.has(group)) groups.set(group, [])
    groups.get(group)!.push(option)
  }

  return [...groups.entries()].map(([label, items]) => ({ label, items }))
})
</script>

<template>
  <SelectRoot
    v-model="internalValue"
    :name="name"
    :disabled="disabled"
    :required="required"
  >
    <SelectTrigger
      :id="id"
      data-choice-select-trigger
      class="choice-select__trigger"
      :class="{
        'choice-select__trigger--compact': compact,
        'choice-select__trigger--placeholder': !modelValue,
      }"
      :aria-describedby="describedBy"
      :aria-invalid="invalid || undefined"
    >
      <SelectValue :placeholder="placeholder" class="choice-select__value" />
      <svg class="choice-select__chevron" viewBox="0 0 20 20" aria-hidden="true">
        <path d="m6 8 4 4 4-4" />
      </svg>
    </SelectTrigger>

    <SelectPortal :to="portalTarget">
      <SelectContent
        position="popper"
        align="start"
        :side-offset="6"
        :collision-padding="10"
        class="choice-select__content"
      >
        <SelectViewport class="choice-select__viewport">
          <SelectGroup v-for="group in groupedOptions" :key="group.label || '__default'">
            <SelectLabel v-if="group.label" class="choice-select__group">
              {{ group.label }}
            </SelectLabel>
            <SelectItem
              v-for="option in group.items"
              :key="option.value"
              :value="option.value"
              :disabled="option.disabled"
              class="choice-select__option"
            >
              <SelectItemText class="choice-select__option-label">
                {{ option.label }}
              </SelectItemText>
              <SelectItemIndicator class="choice-select__check">
                <svg viewBox="0 0 20 20" aria-hidden="true"><path d="m5 10 3 3 7-7" /></svg>
              </SelectItemIndicator>
            </SelectItem>
          </SelectGroup>
        </SelectViewport>
      </SelectContent>
    </SelectPortal>
  </SelectRoot>
</template>

<style>
.choice-select__trigger {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  min-height: 42px;
  padding: 9px 11px;
  border: 1px solid var(--rule-strong);
  border-radius: var(--radius);
  background: var(--ground);
  color: var(--ink);
  font-size: 13px;
  font-weight: 400;
  text-align: left;
  transition: border-color var(--duration) var(--ease), box-shadow var(--duration) var(--ease),
    background var(--duration) var(--ease);
}

.choice-select__trigger:hover:not([data-disabled]) {
  border-color: color-mix(in srgb, var(--rule-strong) 70%, var(--ink));
}

.choice-select__trigger:focus-visible,
.choice-select__trigger[data-state='open'] {
  border-color: var(--focus);
  box-shadow: 0 0 0 2px color-mix(in srgb, var(--focus) 14%, transparent);
  outline: 0;
}

.choice-select__trigger[aria-invalid='true'] {
  border-color: var(--block);
  box-shadow: 0 0 0 2px color-mix(in srgb, var(--block) 12%, transparent);
}

.choice-select__trigger[data-disabled] {
  cursor: not-allowed;
  background: var(--surface-sunk);
  color: var(--ink-faint);
  opacity: 0.75;
}

.choice-select__trigger--compact {
  min-height: 36px;
  padding: 6px 9px;
  font-size: 12px;
}

@media (pointer: coarse) {
  .choice-select__trigger--compact { min-height: 44px; }
}

.choice-select__trigger--placeholder { color: var(--ink-faint); }

.choice-select__value {
  min-width: 0;
  flex: 1;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.choice-select__chevron {
  flex: none;
  width: 16px;
  fill: none;
  stroke: var(--ink-faint);
  stroke-linecap: round;
  stroke-linejoin: round;
  stroke-width: 1.7;
  transition: transform var(--duration) var(--ease);
}

.choice-select__trigger[data-state='open'] .choice-select__chevron { transform: rotate(180deg); }

.choice-select__content {
  z-index: 120;
  min-width: var(--reka-select-trigger-width);
  max-width: min(360px, calc(100vw - 20px));
  max-height: min(280px, var(--reka-select-content-available-height));
  overflow: hidden;
  border: 1px solid var(--rule-strong);
  border-radius: var(--radius-lg);
  background: var(--surface-raised);
  color: var(--ink);
  box-shadow: var(--shadow-lg);
}

.choice-select__viewport {
  max-height: inherit;
  padding: 5px;
}

.choice-select__group {
  display: block;
  padding: 7px 9px 4px;
  color: var(--ink-faint);
  font-size: 9.5px;
  font-weight: 700;
  letter-spacing: 0.09em;
  text-transform: uppercase;
}

.choice-select__option {
  position: relative;
  display: flex;
  align-items: center;
  min-height: 38px;
  padding: 8px 34px 8px 10px;
  border-radius: var(--radius);
  color: var(--ink-soft);
  font-size: 12.5px;
  outline: 0;
  user-select: none;
}

.choice-select__option[data-highlighted] {
  background: var(--surface-hover);
  color: var(--ink);
}

.choice-select__option[data-state='checked'] {
  background: var(--accent-wash);
  color: var(--accent-strong);
  font-weight: 600;
}

.choice-select__option[data-disabled] {
  color: var(--ink-faint);
  opacity: 0.65;
  pointer-events: none;
}

.choice-select__option-label {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.choice-select__check {
  position: absolute;
  right: 10px;
  display: grid;
  place-items: center;
}

.choice-select__check svg {
  width: 15px;
  fill: none;
  stroke: currentColor;
  stroke-linecap: round;
  stroke-linejoin: round;
  stroke-width: 1.9;
}

@media (max-width: 640px) {
  .choice-select__option { min-height: 44px; }
}
</style>
