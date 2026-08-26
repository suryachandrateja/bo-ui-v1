<script setup lang="ts">
/** A content surface. Hierarchy comes from elevation and spacing, not borders. */
withDefaults(defineProps<{ title?: string; note?: string; flush?: boolean }>(), { flush: false })
</script>

<template>
  <section class="panel">
    <header v-if="title || $slots.actions" class="panel__head">
      <div>
        <h2 v-if="title" class="panel__title">{{ title }}</h2>
        <p v-if="note" class="panel__note">{{ note }}</p>
      </div>
      <div v-if="$slots.actions" class="panel__actions"><slot name="actions" /></div>
    </header>
    <div class="panel__body" :class="{ 'panel__body--flush': flush }"><slot /></div>
  </section>
</template>

<style scoped>
.panel {
  background: var(--surface);
  border: 1px solid var(--rule);
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-sm);
  overflow: hidden;
}

.panel__head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  padding: 16px 20px;
  border-bottom: 1px solid var(--rule);
}

.panel__title {
  font-size: 14px;
  font-weight: 600;
}

.panel__note {
  margin-top: 3px;
  font-size: 12.5px;
  color: var(--ink-soft);
  max-width: 70ch;
}

.panel__actions {
  display: flex;
  flex: none;
  gap: 8px;
}

.panel__body {
  padding: 20px;
}

.panel__body--flush {
  padding: 0;
}
</style>
