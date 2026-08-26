<script setup lang="ts">
/**
 * A machine-assigned identifier: node name, revision, checksum, generated table.
 *
 * Rendered monospace and click-to-copy, because in this product identifiers are
 * how you correlate a UI row with a log line, a table, or a support ticket. They
 * are content, not decoration.
 */
import { ref } from 'vue'

const props = withDefaults(
  defineProps<{ value?: string | null; label?: string; truncate?: boolean }>(),
  { truncate: false },
)

const copied = ref(false)

async function copy() {
  if (!props.value) return
  try {
    await navigator.clipboard.writeText(props.value)
    copied.value = true
    window.setTimeout(() => (copied.value = false), 1200)
  } catch {
    /* Clipboard may be unavailable; the value is still visible and selectable. */
  }
}
</script>

<template>
  <button
    v-if="value"
    type="button"
    class="ident"
    :class="{ 'ident--truncate': truncate }"
    :title="label ? `${label}: ${value}` : value"
    :aria-label="`Copy ${label ?? 'identifier'} ${value}`"
    @click="copy"
  >
    <span class="ident__value mono">{{ value }}</span>
    <span class="ident__hint" aria-hidden="true">{{ copied ? 'copied' : 'copy' }}</span>
  </button>
  <span v-else class="ident ident--empty mono">—</span>
</template>

<style scoped>
.ident {
  display: inline-flex;
  align-items: baseline;
  gap: 6px;
  max-width: 100%;
  padding: 1px 5px;
  background: var(--surface-sunk);
  border: 1px solid var(--rule);
  border-radius: var(--radius-sm);
  color: var(--ink-soft);
  font-size: 11.5px;
  text-align: left;
  transition: color var(--duration) var(--ease), border-color var(--duration) var(--ease);
}

.ident:hover {
  color: var(--ink);
  border-color: var(--rule-strong);
}

.ident--truncate .ident__value {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.ident__value {
  font-family: var(--font-mono);
}

.ident__hint {
  flex: none;
  font-family: var(--font-mono);
  font-size: 9px;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--ink-faint);
  opacity: 0;
  transition: opacity var(--duration) var(--ease);
}

.ident:hover .ident__hint,
.ident:focus-visible .ident__hint {
  opacity: 1;
}

.ident--empty {
  background: none;
  border-color: transparent;
  color: var(--ink-faint);
}
</style>
