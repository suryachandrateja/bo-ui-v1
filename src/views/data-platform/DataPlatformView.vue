<script setup lang="ts">
import { computed, nextTick, onMounted, ref } from 'vue'
import { RouterLink, useRoute } from 'vue-router'

import ConfigurationFlow from '../../components/data-platform/ConfigurationFlow.vue'
import DataPlatformNav from '../../components/data-platform/DataPlatformNav.vue'
import Btn from '../../components/ui/Btn.vue'
import Chip from '../../components/ui/Chip.vue'
import Empty from '../../components/ui/Empty.vue'
import Panel from '../../components/ui/Panel.vue'
import * as dataPlatform from '../../lib/dataPlatformApi'

const overview = ref<dataPlatform.DataPlatformOverview | null>(null)
const loading = ref(true)
const error = ref('')
const route = useRoute()

const metrics = computed(() => {
  const summary = overview.value?.summary
  return [
    { label: 'Sources', value: summary?.sources ?? 0 },
    { label: 'Bindings', value: summary?.bindings ?? 0 },
    { label: 'Relations', value: summary?.relations ?? 0 },
    { label: 'Rules', value: summary?.decisions ?? 0 },
    { label: 'Outputs', value: summary?.products ?? 0 },
    { label: 'Published', value: summary?.published ?? 0 },
  ]
})

onMounted(load)

async function load() {
  loading.value = true
  error.value = ''
  try {
    overview.value = await dataPlatform.getOverview()
    await nextTick()
    if (route.hash) document.getElementById(route.hash.slice(1))?.scrollIntoView({ block: 'start' })
  } catch (caught) {
    error.value = caught instanceof Error ? caught.message : 'The data configuration could not be loaded.'
  } finally {
    loading.value = false
  }
}

function stateTone(state: dataPlatform.DefinitionState) {
  if (state === 'Published') return 'published' as const
  if (state === 'Draft') return 'draft' as const
  return 'neutral' as const
}
</script>

<template>
  <section class="dp-page" aria-labelledby="data-platform-heading">
    <div class="dp-page__head">
      <div class="dp-page__title">
        <p class="eyebrow">Governed configuration</p>
        <h1 id="data-platform-heading">Data Platform</h1>
        <p>
          Define how external data contracts bind to the bank's metadata, how reusable typed rules
          are applied in context, and which governed outputs can progress to Ask.
        </p>
      </div>

      <aside class="dp-boundary" aria-label="Demo data boundary">
        <span class="dp-boundary__mark" aria-hidden="true">D</span>
        <div>
          <strong>Fabricated demonstration data</strong>
          <p>{{ overview?.boundary?.statement || 'Configuration and delivery evidence only. Bank rows stay in source systems.' }}</p>
        </div>
      </aside>
    </div>

    <DataPlatformNav />

    <div v-if="loading" class="dp-state" role="status" aria-live="polite">
      <span class="dp-state__spinner" aria-hidden="true" />
      <p>Loading governed data configuration…</p>
    </div>

    <div v-else-if="error" class="dp-state dp-state--error" role="alert">
      <p>{{ error }}</p>
      <Btn size="sm" @click="load">Try again</Btn>
    </div>

    <template v-else-if="overview">
      <dl class="dp-metrics" aria-label="Configuration summary">
        <div v-for="metric in metrics" :key="metric.label" class="dp-metric">
          <dt>{{ metric.label }}</dt>
          <dd>{{ metric.value }}</dd>
        </div>
      </dl>

      <Panel
        title="Configuration flow"
        note="Every output is assembled from exact, versioned definitions. Arrows describe configuration dependency, not movement of row data."
      >
        <ConfigurationFlow
          :sources="overview.sources ?? []"
          :bindings="overview.bindings ?? []"
          :relations="overview.relations ?? []"
          :decisions="overview.decisions ?? []"
          :products="overview.products ?? []"
        />
      </Panel>

      <Panel
        id="sources"
        class="dp-section"
        title="Source contracts"
        note="Schemas, grain, and external location patterns. Profiles may be retained; source records are not."
      >
        <div v-if="overview.sources?.length" class="dp-definition-grid">
          <RouterLink
            v-for="source in overview.sources"
            :key="source.name"
            :to="{ name: 'data-platform.source', params: { source: source.name } }"
            class="dp-definition-card"
          >
            <div class="dp-definition-card__top">
              <span class="dp-definition-card__kind">{{ source.connector_type || 'Data source' }}</span>
              <Chip :tone="stateTone(source.state)" mono>{{ source.state }} · v{{ source.version }}</Chip>
            </div>
            <h3>{{ source.label }}</h3>
            <p class="dp-definition-card__code">{{ source.code }}</p>
            <p v-if="source.description" class="dp-definition-card__description">{{ source.description }}</p>
            <div class="dp-definition-card__facts">
              <span>{{ source.data_format || 'Format not set' }}</span>
              <span>{{ source.field_count == null ? 'Versioned contract' : `${source.field_count} fields` }}</span>
              <span>{{ source.binding_count ?? 0 }} bindings</span>
            </div>
          </RouterLink>
        </div>
        <Empty v-else title="No source contracts" hint="Published source definitions will appear here." />
      </Panel>

      <Panel
        id="decisions"
        class="dp-section"
        title="Rule landscape"
        note="Reusable typed rules stay independent of source fields. Separate applications pin a rule version and map its inputs into context."
      >
        <div v-if="overview.decisions?.length" class="dp-definition-grid">
          <RouterLink
            v-for="decision in overview.decisions"
            :key="decision.name"
            :to="{ name: 'data-platform.rule', params: { decision: decision.name } }"
            class="dp-definition-card"
          >
            <div class="dp-definition-card__top">
              <span class="dp-definition-card__kind">{{ decision.decision_kind || 'Rule' }}</span>
              <Chip :tone="stateTone(decision.state)" mono>{{ decision.state }} · v{{ decision.version }}</Chip>
            </div>
            <h3>{{ decision.label }}</h3>
            <p class="dp-definition-card__code">{{ decision.code }}</p>
            <p v-if="decision.description" class="dp-definition-card__description">{{ decision.description }}</p>
            <div class="dp-definition-card__facts">
              <span>{{ decision.hit_policy || 'Hit policy not set' }}</span>
              <span>{{ decision.input_count == null ? 'Versioned inputs' : `${decision.input_count} inputs` }}</span>
              <span>{{ decision.test_count == null ? 'Test definition' : `${decision.test_count} tests` }}</span>
            </div>
          </RouterLink>
        </div>
        <Empty v-else title="No rules" hint="Reusable rule versions will appear here." />
      </Panel>

      <Panel
        id="outputs"
        class="dp-section"
        title="Governed outputs"
        note="An output reaches Ask only after every referenced definition is published and the execution contract is complete."
      >
        <div v-if="overview.products?.length" class="dp-definition-grid">
          <RouterLink
            v-for="product in overview.products"
            :key="product.name"
            :to="{ name: 'data-platform.product', params: { product: product.name } }"
            class="dp-definition-card"
          >
            <div class="dp-definition-card__top">
              <span class="dp-definition-card__kind">Data product</span>
              <Chip :tone="product.ready_for_ask ? 'allow' : 'warn'">
                {{ product.ready_for_ask ? 'Ask ready' : 'Ask gated' }}
              </Chip>
            </div>
            <h3>{{ product.label }}</h3>
            <p class="dp-definition-card__code">{{ product.code }}@{{ product.version }}</p>
            <p v-if="product.question" class="dp-definition-card__description">“{{ product.question }}”</p>
            <div class="dp-definition-card__facts">
              <span>{{ product.execution_mode || 'Execution not set' }}</span>
              <span>{{ product.blocker_count ?? 0 }} blockers</span>
              <span>{{ product.state }}</span>
            </div>
          </RouterLink>
        </div>
        <Empty v-else title="No governed outputs" hint="Version-pinned data products will appear here." />
      </Panel>

      <Panel
        title="Delivery evidence"
        note="Only external pointers, coverage, checksums, counts, and profiles are retained in this control plane."
        flush
      >
        <div v-if="overview.deliveries?.length" class="dp-table-wrap">
          <table class="dp-table">
            <caption class="sr-only">External delivery evidence retained by the control plane</caption>
            <thead>
              <tr>
                <th scope="col">Source</th>
                <th scope="col">Coverage</th>
                <th scope="col">Records</th>
                <th scope="col">Evidence</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="delivery in overview.deliveries" :key="delivery.name">
                <td>
                  <span class="dp-table__primary">{{ delivery.source_label || delivery.source_code || delivery.source }}</span>
                  <span class="dp-table__secondary mono">{{ delivery.name }}</span>
                </td>
                <td>{{ delivery.coverage_start || 'Open' }} → {{ delivery.coverage_end || 'Open' }}</td>
                <td class="tnum">{{ delivery.record_count ?? 'Profile only' }}</td>
                <td><Chip :tone="delivery.fabricated ? 'warn' : 'neutral'">{{ delivery.fabricated ? 'Fabricated' : (delivery.state || 'Recorded') }}</Chip></td>
              </tr>
            </tbody>
          </table>
        </div>
        <Empty v-else title="No delivery evidence" hint="Accepted external delivery manifests will appear here; rows will not." />
      </Panel>
    </template>
  </section>
</template>
