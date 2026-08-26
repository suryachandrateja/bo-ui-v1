<script setup lang="ts">
/** A small state label. Tone carries meaning; shape stays constant. */
withDefaults(
  defineProps<{
    tone?: 'neutral' | 'draft' | 'published' | 'allow' | 'warn' | 'block' | 'kind'
    mono?: boolean
  }>(),
  { tone: 'neutral', mono: false },
)
</script>

<template>
  <span class="chip" :class="[`chip--${tone}`, { 'chip--mono': mono }]">
    <slot />
  </span>
</template>

<style scoped>
.chip {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 2px 7px;
  border-radius: var(--radius-sm);
  border: 1px solid var(--rule);
  background: var(--surface-sunk);
  color: var(--ink-soft);
  font-size: 11px;
  font-weight: 500;
  white-space: nowrap;
}

.chip--mono {
  font-family: var(--font-mono);
  font-size: 10.5px;
}

.chip--draft {
  color: var(--state-draft);
  background: var(--state-draft-wash);
}

.chip--published {
  color: var(--state-published);
  background: var(--state-published-wash);
  border-color: var(--allow-rule);
}

.chip--allow {
  color: var(--allow);
  background: var(--allow-wash);
  border-color: var(--allow-rule);
}

.chip--warn {
  color: var(--warn);
  background: var(--warn-wash);
  border-color: var(--warn-rule);
}

.chip--block {
  color: var(--block);
  background: var(--block-wash);
  border-color: var(--block-rule);
}

.chip--kind {
  color: var(--layer-kind);
  background: var(--layer-kind-wash);
  border-color: color-mix(in srgb, var(--layer-kind) 22%, transparent);
}
</style>
