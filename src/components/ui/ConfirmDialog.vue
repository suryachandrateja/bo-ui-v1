<script setup lang="ts">
import {
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogOverlay,
  AlertDialogPortal,
  AlertDialogRoot,
  AlertDialogTitle,
} from 'reka-ui'

import Btn from './Btn.vue'

withDefaults(
  defineProps<{
    open: boolean
    title: string
    description: string
    confirmLabel: string
    tone?: 'primary' | 'danger'
    loading?: boolean
  }>(),
  { tone: 'primary', loading: false },
)

const emit = defineEmits<{
  'update:open': [value: boolean]
  confirm: []
}>()
</script>

<template>
  <AlertDialogRoot :open="open" @update:open="emit('update:open', $event)">
    <AlertDialogPortal>
      <AlertDialogOverlay class="confirm-dialog__overlay" />
      <AlertDialogContent class="confirm-dialog__content">
        <AlertDialogTitle class="confirm-dialog__title">{{ title }}</AlertDialogTitle>
        <AlertDialogDescription class="confirm-dialog__description">
          {{ description }}
        </AlertDialogDescription>
        <div class="confirm-dialog__actions">
          <AlertDialogCancel as-child>
            <Btn :disabled="loading">Cancel</Btn>
          </AlertDialogCancel>
          <AlertDialogAction as-child>
            <Btn :variant="tone" :loading="loading" @click.prevent="emit('confirm')">
              {{ confirmLabel }}
            </Btn>
          </AlertDialogAction>
        </div>
      </AlertDialogContent>
    </AlertDialogPortal>
  </AlertDialogRoot>
</template>

<style>
.confirm-dialog__overlay {
  position: fixed;
  z-index: 200;
  inset: 0;
  background: color-mix(in srgb, var(--ink) 32%, transparent);
  backdrop-filter: blur(2px);
}

.confirm-dialog__content {
  position: fixed;
  z-index: 201;
  top: 50%;
  left: 50%;
  width: min(430px, calc(100vw - 28px));
  padding: 22px;
  border: 1px solid var(--rule-strong);
  border-radius: var(--radius-lg);
  background: var(--surface-raised);
  box-shadow: var(--shadow-lg);
  transform: translate(-50%, -50%);
}

.confirm-dialog__title {
  display: block;
  color: var(--ink);
  font-size: 17px;
  font-weight: 600;
}

.confirm-dialog__description {
  display: block;
  margin-top: 8px;
  color: var(--ink-soft);
  font-size: 13px;
  line-height: 1.55;
}

.confirm-dialog__actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  margin-top: 22px;
}

@media (prefers-reduced-motion: no-preference) {
  .confirm-dialog__overlay[data-state='open'] { animation: confirm-fade 140ms ease-out; }
  .confirm-dialog__content[data-state='open'] { animation: confirm-pop 140ms ease-out; }
}

@keyframes confirm-fade {
  from { opacity: 0; }
}

@keyframes confirm-pop {
  from { opacity: 0; transform: translate(-50%, -48%); }
}
</style>
