<script setup lang="ts">
import { storeToRefs } from 'pinia'
import { computed, watch } from 'vue'

import { useAudienceLens } from '../../stores/audienceLens'
import { useSession } from '../../stores/session'
import ChoiceSelect from '../ui/ChoiceSelect.vue'

const lensStore = useAudienceLens()
const session = useSession()
const { activeLens, backendAvailable, lenses, loading, selectedId } = storeToRefs(lensStore)

const options = computed(() =>
  lenses.value.map((lens) => ({
    value: lens.id,
    label: lens.label,
  })),
)

const selection = computed({
  get: () => selectedId.value,
  set: (value: string) => lensStore.select(value),
})

const status = computed(() => {
  if (loading.value) return 'Loading saved views.'
  if (!backendAvailable.value) {
    return `${activeLens.value.description} Saved view composition is not available on this deployment.`
  }
  return activeLens.value.description
})

watch(
  () => session.user,
  (user) => void lensStore.load(user),
  { immediate: true },
)
</script>

<template>
  <div class="audience-lens">
    <label class="audience-lens__label" for="audience-lens-select">View</label>
    <ChoiceSelect
      id="audience-lens-select"
      v-model="selection"
      :options="options"
      :disabled="loading"
      :described-by="'audience-lens-status'"
      :allow-empty="false"
      compact
    />
    <span id="audience-lens-status" class="sr-only" aria-live="polite">{{ status }}</span>
  </div>
</template>

<style scoped>
.audience-lens {
  display: grid;
  grid-template-columns: auto minmax(130px, 190px);
  align-items: center;
  gap: 7px;
  min-width: 0;
}

.audience-lens__label {
  color: var(--ink-faint);
  font-family: var(--font-mono);
  font-size: 9.5px;
  font-weight: 600;
  letter-spacing: 0.09em;
  text-transform: uppercase;
}

@media (max-width: 1050px) {
  .audience-lens {
    grid-template-columns: auto minmax(0, 1fr);
    width: 100%;
  }
}

@media (pointer: coarse) {
  .audience-lens :deep(.choice-select__trigger) {
    min-height: 44px;
  }
}
</style>
