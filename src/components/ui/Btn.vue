<script setup lang="ts">
withDefaults(
  defineProps<{
    variant?: 'primary' | 'secondary' | 'ghost' | 'danger'
    size?: 'sm' | 'md'
    loading?: boolean
    disabled?: boolean
    type?: 'button' | 'submit'
  }>(),
  { variant: 'secondary', size: 'md', loading: false, disabled: false, type: 'button' },
)
</script>

<template>
  <button
    :type="type"
    class="btn"
    :class="[`btn--${variant}`, `btn--${size}`, { 'btn--loading': loading }]"
    :disabled="disabled || loading"
  >
    <span v-if="loading" class="btn__spin" aria-hidden="true" />
    <slot />
  </button>
</template>

<style scoped>
.btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 7px;
  border-radius: var(--radius);
  border: 1px solid var(--rule-strong);
  background: var(--surface);
  color: var(--ink);
  font-weight: 500;
  font-size: 13px;
  min-height: 38px;
  padding: 7px 13px;
  transition: background var(--duration) var(--ease), border-color var(--duration) var(--ease),
    opacity var(--duration) var(--ease);
}

.btn--sm {
  min-height: 32px;
  font-size: 12px;
  padding: 4px 9px;
}

.btn:hover:not(:disabled) {
  background: var(--surface-hover);
}

.btn:disabled {
  opacity: 0.5;
}

.btn--primary {
  background: var(--brand);
  border-color: var(--brand);
  color: #fff;
}

.btn--primary:hover:not(:disabled) {
  background: var(--accent-strong);
  border-color: var(--accent-strong);
}

.btn--ghost {
  background: none;
  border-color: transparent;
  color: var(--ink-soft);
}

.btn--ghost:hover:not(:disabled) {
  background: var(--surface-hover);
  color: var(--ink);
}

.btn--danger {
  color: var(--block);
  border-color: var(--block-rule);
  background: var(--block-wash);
}

.btn__spin {
  width: 11px;
  height: 11px;
  border: 1.5px solid currentColor;
  border-right-color: transparent;
  border-radius: 50%;
  animation: spin 620ms linear infinite;
}

@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}

@media (pointer: coarse) {
  .btn,
  .btn--sm { min-height: 44px; }
}
</style>
