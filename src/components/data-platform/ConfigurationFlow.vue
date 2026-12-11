<script setup lang="ts">
import { RouterLink } from 'vue-router'

import type {
  BindingSummary,
  DecisionSummary,
  ProductSummary,
  RelationSummary,
  SourceSummary,
} from '../../lib/dataPlatformApi'
import Chip from '../ui/Chip.vue'

defineProps<{
  sources: SourceSummary[]
  bindings: BindingSummary[]
  relations: RelationSummary[]
  decisions: DecisionSummary[]
  products: ProductSummary[]
}>()

function stateTone(state: string) {
  if (state === 'Published') return 'published' as const
  if (state === 'Draft') return 'draft' as const
  return 'neutral' as const
}

function endpoint(label?: string | null, field?: string | null) {
  if (!label) return field || 'Not set'
  return field ? `${label}.${field}` : label
}
</script>

<template>
  <ol class="configuration-flow" aria-label="Data configuration flow">
    <li class="configuration-flow__stage">
      <div class="configuration-flow__head">
        <span class="configuration-flow__number">01</span>
        <div><span>Sources</span><small>External contracts</small></div>
      </div>
      <ul v-if="sources.length" class="configuration-flow__items">
        <li v-for="source in sources" :key="source.name">
          <RouterLink :to="{ name: 'data-platform.source', params: { source: source.name } }">
            <span>{{ source.label }}</span>
            <Chip :tone="stateTone(source.state)" mono>v{{ source.version }}</Chip>
          </RouterLink>
        </li>
      </ul>
      <p v-else class="configuration-flow__empty">No sources configured</p>
    </li>

    <li class="configuration-flow__stage">
      <div class="configuration-flow__head">
        <span class="configuration-flow__number">02</span>
        <div><span>Bindings</span><small>Meaning and joins</small></div>
      </div>
      <ul v-if="bindings.length" class="configuration-flow__items">
        <li v-for="binding in bindings" :key="binding.name" class="configuration-flow__relation">
          <span>{{ binding.label }}</span>
          <small>{{ binding.entity_code || binding.code }} · v{{ binding.version }}</small>
        </li>
      </ul>
      <p v-else class="configuration-flow__empty">No bindings configured</p>
    </li>

    <li class="configuration-flow__stage">
      <div class="configuration-flow__head">
        <span class="configuration-flow__number">03</span>
        <div><span>Relations</span><small>Joins and bridges</small></div>
      </div>
      <ul v-if="relations.length" class="configuration-flow__items">
        <li v-for="relation in relations" :key="relation.name" class="configuration-flow__relation">
          <span>{{ relation.label }}</span>
          <small>{{ endpoint(relation.from_label, relation.from_code) }} → {{ endpoint(relation.to_label, relation.to_code) }}</small>
        </li>
      </ul>
      <p v-else class="configuration-flow__empty">No relations configured</p>
    </li>

    <li class="configuration-flow__stage">
      <div class="configuration-flow__head">
        <span class="configuration-flow__number">04</span>
        <div><span>Rules</span><small>Reusable typed logic</small></div>
      </div>
      <ul v-if="decisions.length" class="configuration-flow__items">
        <li v-for="decision in decisions" :key="decision.name">
          <RouterLink :to="{ name: 'data-platform.rule', params: { decision: decision.name } }">
            <span>{{ decision.label }}</span>
            <Chip :tone="stateTone(decision.state)" mono>v{{ decision.version }}</Chip>
          </RouterLink>
        </li>
      </ul>
      <p v-else class="configuration-flow__empty">No rules configured</p>
    </li>

    <li class="configuration-flow__stage">
      <div class="configuration-flow__head">
        <span class="configuration-flow__number">05</span>
        <div><span>Outputs</span><small>Governed products</small></div>
      </div>
      <ul v-if="products.length" class="configuration-flow__items">
        <li v-for="product in products" :key="product.name">
          <RouterLink :to="{ name: 'data-platform.product', params: { product: product.name } }">
            <span>{{ product.label }}</span>
            <Chip :tone="product.ready_for_ask ? 'allow' : 'warn'">
              {{ product.ready_for_ask ? 'Ready' : 'Gated' }}
            </Chip>
          </RouterLink>
        </li>
      </ul>
      <p v-else class="configuration-flow__empty">No outputs configured</p>
    </li>
  </ol>
</template>

<style scoped>
.configuration-flow {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 12px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.configuration-flow__stage {
  position: relative;
  min-width: 0;
  padding: 14px;
  border: 1px solid var(--rule);
  border-radius: var(--radius-lg);
  background: var(--surface-sunk);
}

.configuration-flow__stage:not(:last-child)::after {
  position: absolute;
  z-index: 2;
  top: 24px;
  right: -18px;
  width: 22px;
  content: '→';
  color: var(--ink-faint);
  text-align: center;
}

.configuration-flow__head {
  display: flex;
  align-items: center;
  gap: 9px;
  padding-bottom: 11px;
  border-bottom: 1px solid var(--rule);
}

.configuration-flow__number {
  font-family: var(--font-mono);
  color: var(--accent-strong);
  font-size: 10px;
}

.configuration-flow__head div { display: flex; min-width: 0; flex-direction: column; }
.configuration-flow__head div > span { font-size: 12.5px; font-weight: 600; }
.configuration-flow small { color: var(--ink-faint); font-size: 10.5px; }

.configuration-flow__items {
  display: grid;
  gap: 7px;
  margin: 11px 0 0;
  padding: 0;
  list-style: none;
}

.configuration-flow__items a,
.configuration-flow__relation {
  display: flex;
  min-width: 0;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 8px;
  border-radius: var(--radius);
  background: var(--surface);
  color: var(--ink);
  font-size: 11px;
  text-decoration: none;
}

.configuration-flow__items a:hover { color: var(--accent-strong); box-shadow: inset 0 0 0 1px var(--accent-soft); }
.configuration-flow__items a > span,
.configuration-flow__relation > span { min-width: 0; overflow-wrap: anywhere; }
.configuration-flow__relation { align-items: flex-start; flex-direction: column; }
.configuration-flow__relation small { overflow-wrap: anywhere; }
.configuration-flow__empty { margin-top: 14px; color: var(--ink-faint); font-size: 11px; }

@media (max-width: 1050px) {
  .configuration-flow { grid-template-columns: repeat(3, minmax(0, 1fr)); }
  .configuration-flow__stage::after { display: none; }
}

@media (max-width: 700px) {
  .configuration-flow { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}

@media (max-width: 500px) {
  .configuration-flow { grid-template-columns: 1fr; }
}
</style>
