<script setup lang="ts">
defineProps<{ title: string; hint?: string }>()
</script>

<template>
  <div class="empty">
    <p class="empty__title">{{ title }}</p>
    <p v-if="hint" class="empty__hint">{{ hint }}</p>
    <div v-if="$slots.default" class="empty__action"><slot /></div>
  </div>
</template>

<style scoped>
.empty {
  padding: 40px 20px;
  text-align: center;
}

.empty__title {
  font-size: 13.5px;
  font-weight: 600;
  color: var(--ink);
}

.empty__hint {
  margin-top: 5px;
  font-size: 12.5px;
  color: var(--ink-soft);
  max-width: 52ch;
  margin-inline: auto;
}

.empty__action {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 8px;
  margin-top: 14px;
}
</style>
