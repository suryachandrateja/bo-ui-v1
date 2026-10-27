<script setup lang="ts">
/**
 * Impact as a decision surface, not a toast.
 *
 * The report comes from the same analyzer the publish command runs, so what is
 * shown here is exactly what enforcement will check. Findings are ordered by
 * severity because the blocking one is the only one that changes what you can
 * do next.
 */
import type { ImpactReport } from '../../lib/api'
import Chip from './Chip.vue'
import Identifier from './Identifier.vue'

const props = defineProps<{ report: ImpactReport | null; loading?: boolean }>()

const ORDER = { block: 0, warn: 1, info: 2 } as const
const DECISION_COPY = {
  allow: 'No connected items will be affected.',
  warn: 'Connected items may be affected. Review the details before continuing.',
  block: 'This change needs attention before it can be applied.',
} as const

const sorted = () => [...(props.report?.findings ?? [])].sort((a, b) => ORDER[a.severity] - ORDER[b.severity])
</script>

<template>
  <div class="impact">
    <p v-if="loading" class="impact__loading">Checking connected items…</p>

    <template v-else-if="report">
      <div class="impact__decision" :class="`impact__decision--${report.decision}`">
        <Chip :tone="report.decision">{{ report.decision }}</Chip>
        <p>{{ DECISION_COPY[report.decision] }}</p>
      </div>

      <ul v-if="report.findings.length" class="impact__findings">
        <li v-for="finding in sorted()" :key="finding.category" :class="`f f--${finding.severity}`">
          <div class="f__head">
            <span class="eyebrow">{{ finding.category.replace(/_/g, ' ') }}</span>
            <span class="f__count tnum mono">{{ finding.count }}</span>
          </div>
          <p class="f__summary">{{ finding.summary }}</p>
          <div v-if="finding.sample.length" class="f__sample">
            <Identifier v-for="item in finding.sample" :key="item" :value="item" truncate />
          </div>
        </li>
      </ul>
      <p v-else class="impact__clear">No connected items or in-progress changes are affected.</p>
    </template>
  </div>
</template>

<style scoped>
.impact {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.impact__loading,
.impact__clear {
  font-size: 12.5px;
  color: var(--ink-soft);
}

.impact__decision {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 12px 14px;
  border-radius: var(--radius);
  border: 1px solid var(--rule);
  background: var(--surface-sunk);
}

.impact__decision p {
  font-size: 12.5px;
  color: var(--ink-soft);
}

.impact__decision--allow {
  background: var(--allow-wash);
  border-color: var(--allow-rule);
}

.impact__decision--warn {
  background: var(--warn-wash);
  border-color: var(--warn-rule);
}

.impact__decision--block {
  background: var(--block-wash);
  border-color: var(--block-rule);
}

.impact__findings {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.f {
  padding: 11px 13px;
  border-radius: var(--radius);
  border: 1px solid var(--rule);
  border-left-width: 3px;
  background: var(--surface);
}

.f--info {
  border-left-color: var(--layer-object);
}

.f--warn {
  border-left-color: var(--warn);
}

.f--block {
  border-left-color: var(--block);
}

.f__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.f__count {
  font-size: 12px;
  font-weight: 700;
  color: var(--ink);
}

.f__summary {
  margin-top: 4px;
  font-size: 12.5px;
  color: var(--ink-soft);
  max-width: 72ch;
}

.f__sample {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
  margin-top: 8px;
}
</style>
