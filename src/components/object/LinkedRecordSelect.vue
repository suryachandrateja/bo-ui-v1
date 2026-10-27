<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import {
  ComboboxAnchor,
  ComboboxContent,
  ComboboxInput,
  ComboboxItem,
  ComboboxItemIndicator,
  ComboboxPortal,
  ComboboxRoot,
  ComboboxTrigger,
  ComboboxViewport,
} from 'reka-ui'

import * as api from '../../lib/api'

type PickerOption = {
  value: string
  label: string
  description: string
}

type StaticOption = {
  value: string
  label: string
  description?: string
}

const props = withDefaults(
  defineProps<{
    modelValue: string
    targetDoctype: string
    label?: string
    placeholder?: string
    staticOptions?: StaticOption[]
    id?: string
    describedBy?: string
    invalid?: boolean
    required?: boolean
    disabled?: boolean
  }>(),
  {
    id: undefined,
    label: undefined,
    placeholder: undefined,
    staticOptions: undefined,
    describedBy: undefined,
    invalid: false,
    required: false,
    disabled: false,
  },
)

const emit = defineEmits<{ 'update:modelValue': [value: string] }>()

const open = ref(false)
const search = ref('')
const loading = ref(false)
const error = ref('')
const options = ref<PickerOption[]>([])
let requestId = 0
let searchTimer: ReturnType<typeof setTimeout> | undefined

const selected = computed({
  get: () => props.modelValue || '',
  set: (value) => emit('update:modelValue', String(value ?? '')),
})

const targetLabel = computed(
  () =>
    props.label ||
    (props.targetDoctype || 'record')
      .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
      .replace(/[_-]+/g, ' ')
      .trim(),
)

watch(open, (isOpen) => {
  if (isOpen) {
    search.value = ''
    scheduleSearch('')
  }
})

watch(search, (term) => {
  if (open.value) scheduleSearch(term)
})

watch(
  () => props.targetDoctype,
  () => {
    options.value = []
    if (open.value) scheduleSearch('')
  },
)

watch(
  () => props.staticOptions,
  () => loadOptions(search.value || props.modelValue || ''),
)

onMounted(() => loadOptions(props.modelValue || ''))
onBeforeUnmount(() => clearTimeout(searchTimer))

function stripMarkup(value: string) {
  return value.replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim()
}

function normalizeOption(option: api.LinkSearchOption): PickerOption {
  const description = stripMarkup(String(option.description ?? ''))
  return {
    value: String(option.value),
    label: description || String(option.value),
    description: description && description !== option.value ? String(option.value) : '',
  }
}

function displayValue(value: string) {
  return options.value.find((option) => option.value === value)?.label || value || ''
}

function scheduleSearch(term: string) {
  clearTimeout(searchTimer)
  searchTimer = setTimeout(() => loadOptions(term), 180)
}

async function loadOptions(term: string) {
  if (props.staticOptions) {
    const needle = term.trim().toLowerCase()
    options.value = props.staticOptions
      .filter((option) =>
        [option.label, option.description ?? '', option.value].some((value) =>
          value.toLowerCase().includes(needle),
        ),
      )
      .slice(0, 40)
      .map((option) => ({
        value: option.value,
        label: option.label,
        description: option.description ?? '',
      }))
    error.value = ''
    loading.value = false
    return
  }

  const target = props.targetDoctype.trim()
  if (!target) {
    error.value = 'This field does not specify which records can be selected.'
    options.value = []
    return
  }

  const currentRequest = ++requestId
  loading.value = true
  error.value = ''
  try {
    const rows = await api.searchLinkedRecords(target, term.trim())
    if (currentRequest !== requestId) return
    options.value = rows.map(normalizeOption)
  } catch (caught) {
    if (currentRequest !== requestId) return
    options.value = []
    error.value = caught instanceof Error ? caught.message : 'Records could not be loaded.'
  } finally {
    if (currentRequest === requestId) loading.value = false
  }
}

function clearSelection() {
  if (props.disabled) return
  selected.value = ''
  search.value = ''
  open.value = true
}
</script>

<template>
  <ComboboxRoot
    v-model="selected"
    v-model:open="open"
    :disabled="disabled"
    :required="required"
    :ignore-filter="true"
    :open-on-focus="true"
    :open-on-click="true"
  >
    <ComboboxAnchor
      class="link-picker__control"
      :class="{ 'link-picker__control--invalid': invalid, 'link-picker__control--open': open }"
    >
      <svg class="link-picker__search" viewBox="0 0 20 20" aria-hidden="true">
        <circle cx="8.5" cy="8.5" r="5" />
        <path d="m12.5 12.5 4 4" />
      </svg>
      <ComboboxInput
        :id="id"
        v-model="search"
        class="link-picker__input"
        :display-value="displayValue"
        :placeholder="placeholder || `Search ${targetLabel || 'records'}`"
        :aria-describedby="describedBy"
        :aria-invalid="invalid || undefined"
      />
      <button
        v-if="selected && !disabled"
        type="button"
        class="link-picker__clear"
        aria-label="Clear selection"
        @mousedown.prevent
        @click="clearSelection"
      >
        <svg viewBox="0 0 20 20" aria-hidden="true"><path d="m6 6 8 8M14 6l-8 8" /></svg>
      </button>
      <ComboboxTrigger class="link-picker__trigger" :aria-label="`Show ${targetLabel} records`">
        <svg viewBox="0 0 20 20" aria-hidden="true"><path d="m6 8 4 4 4-4" /></svg>
      </ComboboxTrigger>
    </ComboboxAnchor>

    <ComboboxPortal>
      <ComboboxContent
        position="popper"
        align="start"
        :side-offset="6"
        :collision-padding="10"
        class="link-picker__content"
      >
        <ComboboxViewport class="link-picker__viewport">
          <p v-if="loading" class="link-picker__state" role="status">Loading records…</p>
          <div v-else-if="error" class="link-picker__state link-picker__state--error" role="alert">
            <span>{{ error }}</span>
            <button type="button" @click="loadOptions(search)">Try again</button>
          </div>
          <p v-else-if="!options.length" class="link-picker__state">
            No {{ targetLabel.toLowerCase() || 'matching records' }} found.
          </p>
          <ComboboxItem
            v-for="option in options"
            v-else
            :key="option.value"
            :value="option.value"
            :text-value="`${option.label} ${option.description}`"
            class="link-picker__option"
          >
            <span class="link-picker__option-copy">
              <strong>{{ option.label }}</strong>
              <small v-if="option.description">{{ option.description }}</small>
            </span>
            <ComboboxItemIndicator class="link-picker__check">
              <svg viewBox="0 0 20 20" aria-hidden="true"><path d="m5 10 3 3 7-7" /></svg>
            </ComboboxItemIndicator>
          </ComboboxItem>
        </ComboboxViewport>
      </ComboboxContent>
    </ComboboxPortal>
  </ComboboxRoot>
</template>

<style>
.link-picker__control {
  display: flex;
  align-items: center;
  width: 100%;
  min-height: 42px;
  border: 1px solid var(--rule-strong);
  border-radius: var(--radius);
  background: var(--ground);
  transition: border-color var(--duration) var(--ease), box-shadow var(--duration) var(--ease);
}

.link-picker__control:hover { border-color: color-mix(in srgb, var(--rule-strong) 70%, var(--ink)); }

.link-picker__control:focus-within,
.link-picker__control--open {
  border-color: var(--focus);
  box-shadow: 0 0 0 2px color-mix(in srgb, var(--focus) 14%, transparent);
}

.link-picker__control--invalid {
  border-color: var(--block);
  box-shadow: 0 0 0 2px color-mix(in srgb, var(--block) 12%, transparent);
}

.link-picker__search {
  flex: none;
  width: 16px;
  margin-left: 11px;
  fill: none;
  stroke: var(--ink-faint);
  stroke-linecap: round;
  stroke-width: 1.6;
}

.link-picker__input {
  min-width: 0;
  min-height: 40px;
  flex: 1;
  padding: 9px 8px;
  border: 0;
  outline: 0;
  background: transparent;
  color: var(--ink);
  font-size: 13px;
}

.link-picker__clear,
.link-picker__trigger {
  display: grid;
  flex: none;
  place-items: center;
  width: 34px;
  min-height: 40px;
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--ink-faint);
}

.link-picker__clear:hover,
.link-picker__trigger:hover { color: var(--ink); }

.link-picker__clear svg,
.link-picker__trigger svg,
.link-picker__check svg {
  width: 16px;
  fill: none;
  stroke: currentColor;
  stroke-linecap: round;
  stroke-linejoin: round;
  stroke-width: 1.7;
}

.link-picker__trigger[data-state='open'] svg { transform: rotate(180deg); }

.link-picker__content {
  z-index: 120;
  width: var(--reka-combobox-trigger-width);
  min-width: min(280px, calc(100vw - 20px));
  max-width: min(480px, calc(100vw - 20px));
  max-height: min(300px, var(--reka-combobox-content-available-height));
  overflow: hidden;
  border: 1px solid var(--rule-strong);
  border-radius: var(--radius-lg);
  background: var(--surface-raised);
  color: var(--ink);
  box-shadow: var(--shadow-lg);
}

.link-picker__viewport {
  max-height: inherit;
  padding: 5px;
}

.link-picker__option {
  display: flex;
  align-items: center;
  gap: 12px;
  min-height: 44px;
  padding: 7px 9px;
  border-radius: var(--radius);
  outline: 0;
  cursor: pointer;
  font-size: 12.5px;
  user-select: none;
}

.link-picker__option[data-highlighted] { background: var(--accent-wash); color: var(--accent-strong); }
.link-picker__option[data-state='checked'] { font-weight: 500; }

.link-picker__option-copy {
  display: flex;
  min-width: 0;
  flex: 1;
  flex-direction: column;
  gap: 1px;
}

.link-picker__option-copy strong {
  overflow: hidden;
  font-weight: 500;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.link-picker__option-copy small {
  overflow: hidden;
  color: var(--ink-faint);
  font-family: var(--font-mono);
  font-size: 9.5px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.link-picker__check {
  display: grid;
  flex: none;
  place-items: center;
  width: 18px;
  color: var(--accent-strong);
}

.link-picker__state {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  min-height: 58px;
  margin: 0;
  padding: 12px;
  color: var(--ink-soft);
  font-size: 12px;
}

.link-picker__state--error { color: var(--block); }

.link-picker__state button {
  flex: none;
  padding: 5px 8px;
  border: 1px solid currentColor;
  border-radius: var(--radius);
  background: transparent;
  font-size: 11px;
  font-weight: 600;
}

@media (prefers-reduced-motion: reduce) {
  .link-picker__control { transition: none; }
  .link-picker__trigger svg { transition: none; }
}
</style>
