<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { RouterLink } from 'vue-router'

import Btn from '../../components/ui/Btn.vue'
import Chip from '../../components/ui/Chip.vue'
import Empty from '../../components/ui/Empty.vue'
import Panel from '../../components/ui/Panel.vue'
import * as api from '../../lib/api'
import { useSession } from '../../stores/session'

type CapabilityEdge = api.EdgeView & { direction: 'outbound' | 'inbound' }

const props = defineProps<{ node: string; identity?: api.NodeRow }>()
const emit = defineEmits<{ changed: [] }>()
const session = useSession()

const loading = ref(true)
const loadingMore = ref(false)
const error = ref('')
const pageError = ref('')
const notice = ref('')
const outbound = ref<api.EdgeView[]>([])
const inbound = ref<api.EdgeView[]>([])
const dependencies = ref<api.DependencyView | null>(null)
const adopting = ref('')
const nextCursor = ref<string | null>(null)
let loadRequest = 0
const canAuthor = computed(() =>
  props.identity
    ? session.can('author', props.identity.object_kind, props.identity.object_type)
    : session.can('author'),
)

function isCapability(edge: api.EdgeView) {
  return api.isCapabilityRelationship(edge)
}

const capabilities = computed<CapabilityEdge[]>(() => [
  ...outbound.value.filter(isCapability).map((edge) => ({ ...edge, direction: 'outbound' as const })),
  ...inbound.value.filter(isCapability).map((edge) => ({ ...edge, direction: 'inbound' as const })),
])

function dependencyFor(edge: CapabilityEdge) {
  return dependencies.value?.items.find(
    (dependency) =>
      dependency.provider_node === edge.other &&
      dependency.link_record === edge.link &&
      dependency.link_definition === edge.link_definition,
  )
}

async function load() {
  const request = ++loadRequest
  const node = props.node
  loading.value = true
  error.value = ''
  pageError.value = ''
  notice.value = ''
  outbound.value = []
  inbound.value = []
  dependencies.value = null
  try {
    const [graphResult, dependencyResult] = await Promise.all([
      api.traverse(node),
      api.getDependencies(node),
    ])
    if (request !== loadRequest) return
    outbound.value = graphResult.outbound
    inbound.value = graphResult.inbound
    nextCursor.value = graphResult.next_cursor
    dependencies.value = dependencyResult
  } catch (caught) {
    if (request !== loadRequest) return
    error.value = caught instanceof Error ? caught.message : 'We could not load business capabilities.'
  } finally {
    if (request === loadRequest) loading.value = false
  }
}

async function loadMore() {
  if (!nextCursor.value || loadingMore.value) return
  const request = loadRequest
  loadingMore.value = true
  pageError.value = ''
  try {
    const result = await api.traverse(props.node, nextCursor.value)
    if (request !== loadRequest) return
    appendUnique(outbound.value, result.outbound)
    appendUnique(inbound.value, result.inbound)
    nextCursor.value = result.next_cursor
  } catch (caught) {
    if (request !== loadRequest) return
    pageError.value = caught instanceof Error ? caught.message : 'More capabilities could not be loaded.'
  } finally {
    if (request === loadRequest) loadingMore.value = false
  }
}

function appendUnique(target: api.EdgeView[], rows: api.EdgeView[]) {
  const existing = new Set(target.map((edge) => `${edge.link_definition}:${edge.link}`))
  target.push(...rows.filter((edge) => !existing.has(`${edge.link_definition}:${edge.link}`)))
}

async function adopt(dependency: api.DependencyRow) {
  if (!dependency.available_revision || !canAuthor.value) return
  adopting.value = dependency.name
  error.value = ''
  notice.value = ''
  try {
    await api.adoptDependency(props.node, dependency.name, dependency.available_revision)
    await load()
    notice.value = `${dependency.provider_name} was updated in this object’s draft.`
    emit('changed')
  } catch (caught) {
    error.value = caught instanceof Error ? caught.message : 'The capability update could not be adopted.'
  } finally {
    adopting.value = ''
  }
}

function adoptEdge(edge: CapabilityEdge) {
  const dependency = dependencyFor(edge)
  if (dependency) return adopt(dependency)
}

onMounted(load)
watch(() => props.node, load)
</script>

<template>
  <div class="capabilities">
    <p v-if="error" class="capabilities__error" role="alert">{{ error }}</p>
    <p v-if="notice" class="capabilities__notice" role="status">{{ notice }}</p>

    <Panel
      v-if="!error"
      title="Business capabilities"
      note="Reusable, governed capabilities connected to this object. Execution can be supplied by Ledger or an integrated banking system."
      flush
    >
      <template #actions>
        <Chip>{{ capabilities.length }}</Chip>
      </template>

      <p v-if="loading" class="capabilities__loading" role="status">Loading capabilities…</p>
      <Empty
        v-else-if="!capabilities.length"
        title="No capabilities connected"
        hint="Connect a governed capability such as eligibility, fulfillment, pricing, or enrollment through the bank’s model."
      />

      <ul v-else class="capability-list">
        <li v-for="edge in capabilities" :key="`${edge.direction}-${edge.link}`" class="capability">
          <div class="capability__identity">
            <span class="capability__mark" aria-hidden="true">
              {{ (edge.other_name || edge.other).slice(0, 1) }}
            </span>
            <span>
              <RouterLink :to="{ name: 'object.overview', params: { node: edge.other } }">
                {{ edge.other_name || edge.other }}
              </RouterLink>
              <small>{{ edge.label }}</small>
            </span>
          </div>

          <dl class="capability__facts">
            <div>
              <dt>Connection</dt>
              <dd>{{ edge.direction === 'outbound' ? 'Used by this object' : 'Uses this object' }}</dd>
            </div>
            <div>
              <dt>Versioning</dt>
              <dd>{{ edge.version_behavior || 'Reference' }}</dd>
            </div>
            <div v-if="edge.effective_from || edge.effective_to">
              <dt>Effective</dt>
              <dd>{{ edge.effective_from || 'Any time' }} – {{ edge.effective_to || 'Open ended' }}</dd>
            </div>
          </dl>

          <div v-if="dependencyFor(edge)" class="capability__version">
            <span>
              Business v{{ dependencyFor(edge)?.pinned_business_version }}
              · Revision {{ dependencyFor(edge)?.pinned_revision_number }}
            </span>
            <Chip v-if="dependencyFor(edge)?.update_available" tone="warn">Update available</Chip>
            <Chip v-else tone="published">Current</Chip>
          </div>
          <div v-else class="capability__version">
            <span>Follows the connected capability</span>
            <Chip tone="neutral">Reference</Chip>
          </div>

          <Btn
            v-if="dependencyFor(edge)?.update_available"
            size="sm"
            :loading="adopting === dependencyFor(edge)?.name"
            :disabled="!canAuthor || (Boolean(adopting) && adopting !== dependencyFor(edge)?.name)"
            @click="adoptEdge(edge)"
          >
            Adopt update
          </Btn>
        </li>
      </ul>

      <div v-if="nextCursor || pageError" class="capabilities__pagination">
        <p v-if="pageError" role="alert">{{ pageError }}</p>
        <Btn v-if="nextCursor" size="sm" :disabled="loadingMore" @click="loadMore">
          {{ loadingMore ? 'Loading…' : 'Load more capabilities' }}
        </Btn>
      </div>
    </Panel>
  </div>
</template>

<style scoped>
.capabilities {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.capabilities__error,
.capabilities__notice,
.capabilities__loading {
  margin: 16px 20px;
  padding: 10px 13px;
  border-radius: var(--radius);
  font-size: 12.5px;
}

.capabilities__error {
  border: 1px solid var(--block-rule);
  background: var(--block-wash);
  color: var(--block);
}

.capabilities__notice {
  border: 1px solid var(--allow-rule);
  background: var(--allow-wash);
  color: var(--allow);
}

.capabilities__loading { color: var(--ink-soft); }

.capabilities__pagination {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 12px;
  padding: 14px 20px;
  border-top: 1px solid var(--rule);
}

.capabilities__pagination p { color: var(--block); font-size: 12px; }

.capability-list { margin: 0; padding: 0; list-style: none; }
.capability + .capability { border-top: 1px solid var(--rule); }
.capability {
  display: grid;
  grid-template-columns: minmax(210px, 1.15fr) minmax(260px, 1.25fr) minmax(170px, 0.8fr) auto;
  gap: 18px;
  align-items: center;
  padding: 16px 20px;
}

.capability__identity {
  display: flex;
  align-items: center;
  gap: 11px;
  min-width: 0;
}
.capability__identity > span:last-child {
  display: flex;
  min-width: 0;
  flex-direction: column;
  gap: 2px;
}
.capability__identity a {
  overflow-wrap: anywhere;
  color: var(--ink);
  font-size: 13px;
  font-weight: 600;
  text-decoration: none;
}
.capability__identity a:hover { color: var(--accent-strong); text-decoration: underline; }
.capability__identity small { color: var(--ink-faint); font-size: 10.5px; }
.capability__mark {
  display: grid;
  flex: none;
  place-items: center;
  width: 34px;
  height: 34px;
  border-radius: 9px;
  background: var(--accent-wash);
  color: var(--accent-strong);
  font-weight: 700;
}

.capability__facts {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px 14px;
  margin: 0;
}
.capability__facts div { min-width: 0; }
.capability__facts dt { color: var(--ink-faint); font-size: 9.5px; font-weight: 600; text-transform: uppercase; }
.capability__facts dd { margin: 2px 0 0; overflow-wrap: anywhere; font-size: 11.5px; }
.capability__facts div:last-child:nth-child(3) { grid-column: 1 / -1; }

.capability__version {
  display: flex;
  min-width: 0;
  flex-direction: column;
  align-items: flex-start;
  gap: 6px;
}
.capability__version > span { color: var(--ink-soft); font-size: 10.5px; }

@media (max-width: 980px) {
  .capability { grid-template-columns: minmax(0, 1fr) minmax(230px, 1fr); }
}

@media (max-width: 620px) {
  .capability { grid-template-columns: minmax(0, 1fr); }
  .capability__facts { grid-template-columns: 1fr; }
  .capability__facts div:last-child:nth-child(3) { grid-column: auto; }
}
</style>
