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
const intelligence = ref<api.MetadataGraph | null>(null)
const graphAvailable = ref(true)
const intelligenceAvailable = ref(true)
let loadRequest = 0

const displayedRevision = computed(
  () => content.value?.draft ?? content.value?.pending ?? content.value?.published,
)

const displayedContent = computed(() => displayedRevision.value?.content ?? {})
const displayedClassifications = computed(() => displayedRevision.value?.classifications ?? [])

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

const impactPaths = computed(() => intelligence.value?.paths.slice(0, 5) ?? [])
const intelligenceNodes = computed(
  () => new Map((intelligence.value?.nodes ?? []).map((item) => [item.node, item])),
)
async function load() {
  const request = ++loadRequest
  const node = props.node
  loading.value = true
  error.value = ''
  content.value = null
  outbound.value = []
  inbound.value = []
  intelligence.value = null
  graphAvailable.value = true
  intelligenceAvailable.value = true
  try {
    const [contentResult, graphResult, intelligenceResult] = await Promise.all([
      api.getContent(node),
      api.traverse(node).catch(() => null),
      api.exploreMetadataGraph(node).catch(() => null),
    ])
    if (request !== loadRequest) return
    content.value = contentResult
    outbound.value = graphResult?.outbound ?? []
    inbound.value = graphResult?.inbound ?? []
    intelligence.value = intelligenceResult
    graphAvailable.value = Boolean(graphResult)
    intelligenceAvailable.value = Boolean(intelligenceResult)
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

function pathDestination(path: api.MetadataGraphPath) {
  const destination = intelligenceNodes.value.get(path.destination)
  return destination?.display_name || destination?.node || path.destination
}

function pathProvenance(path: api.MetadataGraphPath) {
  return path.steps.map((step) => step.label).join(' → ')
}

onMounted(load)
watch(() => props.node, load)
</script>

<template>
  <div class="overview">
    <p v-if="error" class="overview__error" role="alert">{{ error }}</p>
    <p v-if="loading" class="overview__loading" role="status">Loading overview…</p>

    <template v-else-if="!error">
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
          <div v-if="displayedClassifications.length" class="overview__classifications">
            <span>Business classifications on revision {{ displayedRevision?.revision_number }}</span>
            <div>
              <Chip v-for="item in displayedClassifications" :key="`${item.scheme}-${item.name}`">
                {{ item.scheme_label || item.scheme }}: {{ item.label }}
              </Chip>
            </div>
          </div>
          <template #actions>
            <RouterLink :to="{ name: 'object.content', params: { node } }" class="overview__panel-link">
              Open configuration
            </RouterLink>
          </template>
        </Panel>

        <Panel title="Operational reach" note="Multi-hop impact paths across the bank’s metadata graph.">
          <Empty
            v-if="!intelligenceAvailable && !graphAvailable"
            title="Operational context is unavailable"
            hint="The business configuration is still available; try Connections again later."
          />
          <Empty
            v-else-if="intelligenceAvailable && !intelligence?.summary.affected_nodes"
            title="No operational connections yet"
            hint="Connect this object to the business definitions it uses or influences."
          />
          <template v-else-if="intelligenceAvailable && intelligence">
            <div class="overview__reach-summary">
              <span><strong>{{ intelligence.summary.affected_nodes }}</strong> affected</span>
              <span><strong>{{ intelligence.summary.path_count }}</strong> paths</span>
              <span><strong>{{ intelligence.summary.max_depth_reached }}</strong> hops</span>
            </div>
            <ul class="overview__paths">
              <li v-for="path in impactPaths" :key="`${path.direction}-${path.destination}`">
                <span class="overview__path-direction" :class="`overview__path-direction--${path.direction}`">
                  {{ path.direction === 'upstream' ? 'Used by' : 'Uses' }}
                </span>
                <span>
                  <strong>{{ pathDestination(path) }}</strong>
                  <small>{{ pathProvenance(path) }}</small>
                </span>
                <Chip tone="kind">{{ path.depth }} {{ path.depth === 1 ? 'hop' : 'hops' }}</Chip>
              </li>
            </ul>
            <p v-if="intelligence.bounds.truncated" class="overview__truncated">
              Showing a bounded result; {{ intelligence.bounds.truncation_reasons.join(' and ') }} was reached.
            </p>
          </template>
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
              View connections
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
  grid-template-columns: repeat(5, minmax(0, 1fr));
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
.overview__signal-link,
.overview__panel-link {
  color: var(--accent-strong);
  font-size: 11.5px;
  font-weight: 600;
  text-decoration: none;
}
.overview__signal-link {
  padding: 0;
  border: 0;
  background: transparent;
  text-align: left;
}
.overview__signals a:hover,
.overview__signal-link:hover,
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
.overview__classifications { margin-top: 18px; padding-top: 14px; border-top: 1px solid var(--rule); }
.overview__classifications > span { color: var(--ink-faint); font-size: 10.5px; }
.overview__classifications > div { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 7px; }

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

.overview__reach-summary {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 6px;
  margin-bottom: 12px;
}

.overview__reach-summary span {
  display: flex;
  min-width: 0;
  flex-direction: column;
  padding: 8px;
  border-radius: var(--radius);
  background: var(--surface-sunk);
  color: var(--ink-faint);
  font-size: 9.5px;
  text-align: center;
}

.overview__reach-summary strong { color: var(--ink); font-size: 16px; }
.overview__paths,
.overview__findings { margin: 0; padding: 0; list-style: none; }
.overview__paths li { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; align-items: center; gap: 9px; padding: 9px 0; border-top: 1px solid var(--rule); }
.overview__paths li:first-child { padding-top: 0; border-top: 0; }
.overview__paths li > span:nth-child(2) { display: flex; min-width: 0; flex-direction: column; gap: 2px; }
.overview__paths strong { overflow-wrap: anywhere; font-size: 12px; font-weight: 600; }
.overview__paths small { overflow-wrap: anywhere; color: var(--ink-faint); font-size: 9.5px; }
.overview__path-direction { padding: 2px 5px; border-radius: var(--radius-sm); background: var(--surface-sunk); color: var(--ink-soft); font-size: 9px; font-weight: 600; }
.overview__path-direction--upstream { background: var(--warm-wash); color: var(--warm); }
.overview__path-direction--downstream { background: var(--accent-wash); color: var(--accent-strong); }
.overview__truncated { margin-top: 9px; color: var(--warn); font-size: 10.5px; }
.overview__health { scroll-margin-top: 84px; }
.overview__findings { display: grid; gap: 11px; }
.overview__findings li { display: flex; align-items: flex-start; gap: 10px; padding-bottom: 11px; border-bottom: 1px solid var(--rule); }
.overview__findings li:last-child { padding-bottom: 0; border-bottom: 0; }
.overview__findings li > span { display: flex; min-width: 0; flex-direction: column; gap: 2px; }
.overview__findings strong { font-size: 12.5px; }
.overview__findings small { color: var(--ink-faint); font-size: 9.5px; overflow-wrap: anywhere; }
.overview__findings p { margin-top: 3px; color: var(--ink-soft); font-size: 11.5px; }
.overview__findings em { margin-top: 3px; color: var(--ink); font-size: 10.5px; font-style: normal; font-weight: 600; }

@media (max-width: 1050px) {
  .overview__signals { grid-template-columns: repeat(3, minmax(0, 1fr)); }
  .overview__signals article:nth-child(4) { border-left: 0; border-top: 1px solid var(--rule); }
  .overview__signals article:nth-child(5) { border-top: 1px solid var(--rule); }
  .overview__grid { grid-template-columns: 1fr; }
}

@media (max-width: 700px) {
  .overview__signals { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .overview__signals article:nth-child(3),
  .overview__signals article:nth-child(5) { border-left: 0; }
  .overview__signals article:nth-child(3) { border-top: 1px solid var(--rule); }
}

@media (max-width: 540px) {
  .overview__signals { grid-template-columns: 1fr; }
  .overview__signals article { min-height: 96px; }
  .overview__signals article + article { border-top: 1px solid var(--rule); border-left: 0; }
  .overview__facts { grid-template-columns: 1fr; }
  .overview__paths li { grid-template-columns: minmax(0, 1fr) auto; }
  .overview__path-direction { grid-column: 1 / -1; width: fit-content; }
}
</style>
