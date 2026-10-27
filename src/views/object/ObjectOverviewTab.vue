<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { RouterLink } from 'vue-router'

import Chip from '../../components/ui/Chip.vue'
import Empty from '../../components/ui/Empty.vue'
import Panel from '../../components/ui/Panel.vue'
import * as api from '../../lib/api'

const props = defineProps<{ node: string; identity: api.NodeRow }>()

const loading = ref(true)
const error = ref('')
const content = ref<api.ContentView | null>(null)
const outbound = ref<api.EdgeView[]>([])
const inbound = ref<api.EdgeView[]>([])
const dependencies = ref<api.DependencyView | null>(null)
const graphAvailable = ref(true)
const dependenciesAvailable = ref(true)
let loadRequest = 0

const displayedRevision = computed(
  () => content.value?.draft ?? content.value?.pending ?? content.value?.published,
)

const displayedContent = computed(() => displayedRevision.value?.content ?? {})

const summaryFields = computed(() => {
  const values = displayedContent.value
  return (content.value?.contract ?? [])
    .filter((field) => field.enabled && !field.repeatable)
    .map((field) => ({
      key: field.field_key,
      label: field.label,
      value: values[field.field_key],
    }))
    .filter((field) => field.value !== null && field.value !== undefined && field.value !== '')
    .slice(0, 6)
})

const capabilityEdges = computed(() =>
  [...outbound.value, ...inbound.value].filter(api.isCapabilityRelationship),
)

const businessConnections = computed(
  () => outbound.value.length + inbound.value.length - capabilityEdges.value.length,
)

const updateCount = computed(
  () => dependencies.value?.items.filter((dependency) => dependency.update_available).length ?? 0,
)

const governance = computed(() => {
  if (content.value?.draft) return { label: 'Draft changes', tone: 'draft' as const }
  if (content.value?.pending?.governance_state === 'Scheduled') {
    return { label: 'Scheduled', tone: 'warn' as const }
  }
  if (content.value?.pending) return { label: 'Approved', tone: 'allow' as const }
  if (content.value?.published) return { label: 'Active', tone: 'published' as const }
  return { label: 'Not configured', tone: 'neutral' as const }
})

async function load() {
  const request = ++loadRequest
  const node = props.node
  loading.value = true
  error.value = ''
  content.value = null
  outbound.value = []
  inbound.value = []
  dependencies.value = null
  graphAvailable.value = true
  dependenciesAvailable.value = true
  try {
    const [contentResult, graphResult, dependencyResult] = await Promise.all([
      api.getContent(node),
      api.traverse(node).catch(() => null),
      api.getDependencies(node).catch(() => null),
    ])
    if (request !== loadRequest) return
    content.value = contentResult
    outbound.value = graphResult?.outbound ?? []
    inbound.value = graphResult?.inbound ?? []
    dependencies.value = dependencyResult
    graphAvailable.value = Boolean(graphResult)
    dependenciesAvailable.value = Boolean(dependencyResult)
  } catch (caught) {
    if (request !== loadRequest) return
    error.value = caught instanceof Error ? caught.message : 'We could not load this overview.'
  } finally {
    if (request === loadRequest) loading.value = false
  }
}

function formatValue(value: unknown) {
  if (typeof value === 'boolean') return value ? 'Yes' : 'No'
  if (Array.isArray(value)) return `${value.length} ${value.length === 1 ? 'item' : 'items'}`
  if (typeof value === 'object' && value !== null) return 'Structured configuration'
  return String(value)
}

onMounted(load)
watch(() => props.node, load)
</script>

<template>
  <div class="overview">
    <p v-if="error" class="overview__error" role="alert">{{ error }}</p>
    <p v-if="loading" class="overview__loading" role="status">Loading overview…</p>

    <template v-else-if="!error">
      <section class="overview__signals" aria-label="Object summary">
        <article>
          <span class="eyebrow">Governance</span>
          <Chip :tone="governance.tone">{{ governance.label }}</Chip>
        </article>
        <article>
          <span class="eyebrow">Business capabilities</span>
          <strong>{{ graphAvailable ? capabilityEdges.length : '—' }}</strong>
          <RouterLink :to="{ name: 'object.capabilities', params: { node } }">View capabilities</RouterLink>
        </article>
        <article>
          <span class="eyebrow">Business connections</span>
          <strong>{{ graphAvailable ? businessConnections : '—' }}</strong>
          <RouterLink :to="{ name: 'object.relationships', params: { node } }">View connections</RouterLink>
        </article>
        <article>
          <span class="eyebrow">Dependency updates</span>
          <strong>{{ dependenciesAvailable ? updateCount : '—' }}</strong>
          <RouterLink :to="{ name: 'object.relationships', params: { node } }">
            {{ updateCount ? 'Review updates' : 'View dependencies' }}
          </RouterLink>
        </article>
      </section>

      <div class="overview__grid">
        <Panel
          title="Business configuration"
          :note="`Values currently presented for ${identity.display_name || identity.name}.`"
        >
          <Empty
            v-if="!summaryFields.length"
            title="Configuration has not been completed"
            hint="Open Configuration to define this business object."
          />
          <dl v-else class="overview__facts">
            <div v-for="field in summaryFields" :key="field.key">
              <dt>{{ field.label }}</dt>
              <dd>{{ formatValue(field.value) }}</dd>
            </div>
          </dl>
          <template #actions>
            <RouterLink :to="{ name: 'object.content', params: { node } }" class="overview__panel-link">
              Open configuration
            </RouterLink>
          </template>
        </Panel>

        <Panel title="Operational reach" note="What this definition connects to across the bank.">
          <Empty
            v-if="!graphAvailable"
            title="Operational context is unavailable"
            hint="The business configuration is still available; try Connections again later."
          />
          <Empty
            v-else-if="!outbound.length && !inbound.length"
            title="No operational connections yet"
            hint="Connect this object to the definitions and capabilities it governs."
          />
          <ul v-else class="overview__connections">
            <li v-for="edge in [...outbound, ...inbound].slice(0, 6)" :key="`${edge.link}-${edge.other}`">
              <span>
                <strong>{{ edge.other_name || edge.other }}</strong>
                <small>{{ edge.label }}</small>
              </span>
              <Chip v-if="edge.other_kind" tone="kind">{{ edge.other_kind }}</Chip>
            </li>
          </ul>
          <template #actions>
            <RouterLink :to="{ name: 'object.relationships', params: { node } }" class="overview__panel-link">
              Explore graph
            </RouterLink>
          </template>
        </Panel>
      </div>
    </template>
  </div>
</template>

<style scoped>
.overview {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.overview__error,
.overview__loading {
  padding: 11px 14px;
  border-radius: var(--radius);
  font-size: 12.5px;
}

.overview__error {
  border: 1px solid var(--block-rule);
  background: var(--block-wash);
  color: var(--block);
}

.overview__loading { color: var(--ink-soft); }

.overview__signals {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  overflow: hidden;
  border: 1px solid var(--rule);
  border-radius: var(--radius-lg);
  background: var(--surface);
  box-shadow: var(--shadow-sm);
}

.overview__signals article {
  display: flex;
  min-width: 0;
  min-height: 112px;
  flex-direction: column;
  align-items: flex-start;
  justify-content: space-between;
  gap: 8px;
  padding: 16px;
}

.overview__signals article + article { border-left: 1px solid var(--rule); }
.overview__signals strong { font-size: 24px; font-variant-numeric: tabular-nums; }
.overview__signals a,
.overview__panel-link {
  color: var(--accent-strong);
  font-size: 11.5px;
  font-weight: 600;
  text-decoration: none;
}
.overview__signals a:hover,
.overview__panel-link:hover { text-decoration: underline; }

.overview__grid {
  display: grid;
  grid-template-columns: minmax(0, 1.15fr) minmax(300px, 0.85fr);
  gap: 16px;
  align-items: start;
}

.overview__facts {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 18px 28px;
  margin: 0;
}

.overview__facts div { min-width: 0; }
.overview__facts dt {
  margin-bottom: 4px;
  color: var(--ink-faint);
  font-size: 10.5px;
  font-weight: 600;
  letter-spacing: 0.05em;
  text-transform: uppercase;
}
.overview__facts dd { margin: 0; overflow-wrap: anywhere; font-size: 13px; }

.overview__connections { margin: 0; padding: 0; list-style: none; }
.overview__connections li {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 10px 0;
  border-top: 1px solid var(--rule);
}
.overview__connections li:first-child { padding-top: 0; border-top: 0; }
.overview__connections span { display: flex; min-width: 0; flex-direction: column; gap: 2px; }
.overview__connections strong { overflow-wrap: anywhere; font-size: 12.5px; font-weight: 500; }
.overview__connections small { color: var(--ink-faint); font-size: 10.5px; }

@media (max-width: 900px) {
  .overview__signals { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .overview__signals article:nth-child(3) { border-left: 0; border-top: 1px solid var(--rule); }
  .overview__signals article:nth-child(4) { border-top: 1px solid var(--rule); }
  .overview__grid { grid-template-columns: 1fr; }
}

@media (max-width: 540px) {
  .overview__signals { grid-template-columns: 1fr; }
  .overview__signals article { min-height: 96px; }
  .overview__signals article + article { border-top: 1px solid var(--rule); border-left: 0; }
  .overview__facts { grid-template-columns: 1fr; }
}
</style>
