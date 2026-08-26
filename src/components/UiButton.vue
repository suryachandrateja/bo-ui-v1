<script setup lang="ts">
withDefaults(
  defineProps<{
    variant?: 'solid' | 'outline' | 'ghost'
    theme?: 'blue' | 'gray'
    icon?: string
    iconLeft?: string
    label?: string
    tooltip?: string
    loading?: boolean
    disabled?: boolean
    type?: 'button' | 'submit' | 'reset'
  }>(),
  {
    variant: 'outline',
    theme: 'gray',
    loading: false,
    disabled: false,
    type: 'button',
  },
)
</script>

<template>
  <button
    :class="['ui-button', `ui-button--${variant}`, `ui-button--${theme}`, { 'ui-button--icon': icon }]"
    :type="type"
    :disabled="disabled || loading"
    :aria-busy="loading || undefined"
    :aria-label="icon ? label : undefined"
    :title="tooltip"
  >
    <span v-if="loading" class="ui-button__spinner" aria-hidden="true" />
    <span v-else-if="iconLeft" :class="iconLeft" class="ui-button__icon" aria-hidden="true" />
    <span v-if="icon" :class="icon" class="ui-button__icon" aria-hidden="true" />
    <span v-if="$slots.default" class="ui-button__label"><slot /></span>
    <span v-else-if="label && !icon" class="ui-button__label">{{ label }}</span>
  </button>
</template>

<style scoped>
.ui-button {
  display: inline-flex;
  min-height: 44px;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 8px 12px;
  border: 1px solid transparent;
  border-radius: 6px;
  font: inherit;
  font-size: 14px;
  font-weight: 600;
  line-height: 1.2;
  white-space: nowrap;
  transition:
    color 160ms ease,
    background-color 160ms ease,
    border-color 160ms ease;
}

.ui-button--solid.ui-button--blue {
  color: #ffffff;
  background: var(--blue);
}

.ui-button--solid.ui-button--blue:hover {
  background: var(--blue-dark);
}

.ui-button--outline {
  border-color: var(--line-strong);
  color: var(--ink);
  background: var(--panel);
}

.ui-button--outline:hover,
.ui-button--ghost:hover {
  background: var(--panel-soft);
}

.ui-button--ghost {
  color: var(--ink);
  background: transparent;
}

.ui-button--icon {
  width: 44px;
  padding: 0;
}

.ui-button:disabled {
  opacity: 0.58;
}

.ui-button__icon {
  width: 18px;
  height: 18px;
  flex: 0 0 auto;
  color: inherit !important;
  background-color: currentColor;
}

.ui-button__spinner {
  width: 16px;
  height: 16px;
  flex: 0 0 auto;
  border: 2px solid currentColor;
  border-right-color: transparent;
  border-radius: 999px;
  animation: ui-button-spin 700ms linear infinite;
}

@keyframes ui-button-spin {
  to {
    transform: rotate(360deg);
  }
}
</style>
