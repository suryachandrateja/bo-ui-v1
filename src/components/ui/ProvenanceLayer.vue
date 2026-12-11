<script setup lang="ts">
/**
 * Where an effective value came from.
 *
 * The one place the precedence hue is allowed to appear, and the reason it
 * exists as three stops: deepest is the inherited baseline, lightest is the
 * value actually in force. A reader learns the order from the colour without
 * being told.
 *
 * Overrides are shown as a chain rather than a single winner, because "Kind
 * said X, Type narrowed it" is the explanation, not "Type".
 */
const props = defineProps<{
  sourceLayer: 'kind' | 'type' | 'object'
  overriddenBy?: string[]
}>()

const LABEL: Record<string, string> = {
  kind: 'Object Kind',
  type: 'Object Type',
  object: 'This item',
}

const chain = [props.sourceLayer, ...(props.overriddenBy ?? [])] as ('kind' | 'type' | 'object')[]
</script>

<template>
  <span class="prov" :title="chain.map((l) => LABEL[l]).join(' → ')">
    <span
      v-for="(layer, index) in chain"
      :key="`${layer}-${index}`"
      class="prov__step"
      :class="`prov__step--${layer}`"
    >
      {{ LABEL[layer] }}
    </span>
    <span v-if="chain.length > 1" class="prov__note">customized</span>
  </span>
</template>

<style scoped>
.prov {
  display: inline-flex;
  align-items: center;
  gap: 3px;
}

.prov__step {
  font-family: var(--font-mono);
  font-size: 9.5px;
  font-weight: 500;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  padding: 2px 5px;
  border-radius: var(--radius-sm);
  border: 1px solid transparent;
}

.prov__step--kind {
  color: var(--layer-kind);
  background: var(--layer-kind-wash);
  border-color: color-mix(in srgb, var(--layer-kind) 24%, transparent);
}

.prov__step--type {
  color: var(--layer-type);
  background: var(--layer-type-wash);
  border-color: color-mix(in srgb, var(--layer-type) 24%, transparent);
}

.prov__step--object {
  color: var(--layer-object);
  background: var(--layer-object-wash);
  border-color: color-mix(in srgb, var(--layer-object) 30%, transparent);
}

.prov__note {
  font-family: var(--font-mono);
  font-size: 9px;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: var(--ink-faint);
  margin-left: 2px;
}
</style>
