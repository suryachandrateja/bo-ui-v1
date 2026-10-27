<script setup lang="ts">
/**
 * Both business-facing views of a relationship set.
 *
 * An edge is stored once, in its Definition's canonical direction. Downstream
 * and upstream below are read from the same records -- the inverse is never a
 * second row, which is why a relationship can never disagree with itself.
 */
import { computed, onMounted, ref, watch } from 'vue'
import { RouterLink } from 'vue-router'

import Btn from '../../components/ui/Btn.vue'
import Chip from '../../components/ui/Chip.vue'
import Empty from '../../components/ui/Empty.vue'
import Panel from '../../components/ui/Panel.vue'
import * as api from '../../lib/api'
import { useSession } from '../../stores/session'

const props = defineProps<{ node: string; identity?: api.NodeRow }>()
const emit = defineEmits<{ changed: [] }>()
const session = useSession()

const loading = ref(true)
const loadingMore = ref(false)
const error = ref('')
const pageError = ref('')
const outbound = ref<api.EdgeView[]>([])
const inbound = ref<api.EdgeView[]>([])
const dependencies = ref<api.DependencyView | null>(null)
const adopting = ref('')
const notice = ref('')
const nextCursor = ref<string | null>(null)
let loadRequest = 0
const canAuthor = computed(() =>
  props.identity
    ? session.can('author', props.identity.object_kind, props.identity.object_type)
    : session.can('author'),
)

const businessOutbound = computed(() =>
  outbound.value.filter((edge) => !api.isCapabilityRelationship(edge)),
)
const businessInbound = computed(() =>
  inbound.value.filter((edge) => !api.isCapabilityRelationship(edge)),
)
const relationshipDependencies = computed(
  () =>
    dependencies.value?.items.filter(
      (dependency) => !api.isCapabilityRelationship(dependency),
    ) ?? [],
)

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
    const [result, dependencyResult] = await Promise.all([
      api.traverse(node),
      api.getDependencies(node),
    ])
    if (request !== loadRequest) return
    outbound.value = result.outbound
    inbound.value = result.inbound
    nextCursor.value = result.next_cursor
    dependencies.value = dependencyResult
  } catch (caught) {
    if (request !== loadRequest) return
    error.value = caught instanceof Error ? caught.message : 'We could not load this item’s connections.'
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
    pageError.value = caught instanceof Error ? caught.message : 'More connections could not be loaded.'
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
    notice.value = `${dependency.provider_name} was updated in this item’s draft.`
    emit('changed')
  } catch (caught) {
    error.value = caught instanceof Error ? caught.message : 'The dependency could not be updated.'
  } finally {
    adopting.value = ''
  }
}

onMounted(load)
watch(() => props.node, load)
</script>

<template>
  <div class="rel">
    <p v-if="error" class="rel__error" role="alert">{{ error }}</p>
    <p v-if="notice" class="rel__notice" role="status">{{ notice }}</p>
    <p v-if="loading" class="rel__loading" role="status">Loading connections…</p>

    <template v-if="!loading && !error">
      <Panel
      v-if="relationshipDependencies.length"
      title="Versioned dependencies"
      :note="dependencies?.is_draft ? 'Pins shown for the open draft.' : 'Pins used by the active revision.'"
      flush
    >
      <template #actions><Chip>{{ relationshipDependencies.length }}</Chip></template>
      <ul class="dependency-list">
        <li v-for="dependency in relationshipDependencies" :key="dependency.name" class="dependency">
          <div class="dependency__identity">
            <RouterLink :to="{ name: 'object.content', params: { node: dependency.provider_node } }">
              {{ dependency.provider_name }}
            </RouterLink>
            <span>{{ dependency.provider_kind || 'Business object' }}</span>
          </div>
          <div class="dependency__pin">
            <span>Pinned</span>
            <strong>Business v{{ dependency.pinned_business_version }} · Revision {{ dependency.pinned_revision_number }}</strong>
          </div>
          <div v-if="dependency.update_available" class="dependency__available">
            <Chip tone="warn">Update available</Chip>
            <span>Business v{{ dependency.available_business_version }} · Revision {{ dependency.available_revision_number }}</span>
          </div>
          <Chip v-else tone="published">Current pin</Chip>
          <Btn
            v-if="dependency.update_available"
            size="sm"
            :loading="adopting === dependency.name"
            :disabled="!canAuthor || (Boolean(adopting) && adopting !== dependency.name)"
            @click="adopt(dependency)"
          >
            Adopt in draft
          </Btn>
        </li>
      </ul>
      </Panel>

      <Panel title="This item connects to" note="Related business items that this item references." flush>
      <template #actions><Chip>{{ businessOutbound.length }}</Chip></template>
      <Empty v-if="!loading && !businessOutbound.length" title="No connected items yet" />
      <ul v-else class="edges">
        <li v-for="edge in businessOutbound" :key="edge.link">
          <div class="edge">
            <Chip mono tone="kind">{{ edge.label }}</Chip>
            <RouterLink :to="{ name: 'object', params: { node: edge.other } }" class="edge__other">
              {{ edge.other_name || edge.other }}
            </RouterLink>
            <Chip v-if="edge.other_kind" tone="neutral">{{ edge.other_kind }}</Chip>
            <span class="edge__spacer" />
            <span class="edge__direction">View item</span>
          </div>
        </li>
      </ul>
      </Panel>

      <Panel title="Items that connect here" note="Other business items that depend on or reference this one." flush>
      <template #actions><Chip>{{ businessInbound.length }}</Chip></template>
      <Empty v-if="!loading && !businessInbound.length" title="No items connect here yet" />
      <ul v-else class="edges">
        <li v-for="edge in businessInbound" :key="edge.link">
          <div class="edge">
            <Chip mono tone="kind">{{ edge.label }}</Chip>
            <RouterLink :to="{ name: 'object', params: { node: edge.other } }" class="edge__other">
              {{ edge.other_name || edge.other }}
            </RouterLink>
            <Chip v-if="edge.other_kind" tone="neutral">{{ edge.other_kind }}</Chip>
            <span class="edge__spacer" />
            <span class="edge__direction">View item</span>
          </div>
        </li>
      </ul>
      </Panel>

      <div v-if="nextCursor || pageError" class="rel__pagination">
        <p v-if="pageError" role="alert">{{ pageError }}</p>
        <Btn v-if="nextCursor" size="sm" :disabled="loadingMore" @click="loadMore">
          {{ loadingMore ? 'Loading…' : 'Load more connections' }}
        </Btn>
      </div>
    </template>
  </div>
</template>

<style scoped>
.rel {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.rel__error {
  padding: 10px 13px;
  border-radius: var(--radius);
  background: var(--block-wash);
  border: 1px solid var(--block-rule);
  color: var(--block);
  font-size: 12.5px;
}

.rel__notice {
  padding: 10px 13px;
  border: 1px solid var(--allow-rule);
  border-radius: var(--radius);
  background: var(--allow-wash);
  color: var(--allow);
  font-size: 12.5px;
}

.rel__loading { color: var(--ink-soft); font-size: 12.5px; }

.rel__pagination {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 12px;
}

.rel__pagination p { color: var(--block); font-size: 12px; }

.dependency-list { margin: 0; padding: 0; list-style: none; }
.dependency + .dependency { border-top: 1px solid var(--rule); }
.dependency {
  display: grid;
  grid-template-columns: minmax(170px, 1.2fr) minmax(190px, 1fr) minmax(180px, 1fr) auto;
  gap: 14px;
  align-items: center;
  padding: 14px 20px;
}
.dependency__identity, .dependency__pin, .dependency__available { display: flex; flex-direction: column; gap: 3px; min-width: 0; }
.dependency__identity a { color: var(--ink); font-size: 13px; font-weight: 600; text-decoration: none; }
.dependency__identity a:hover { color: var(--accent-strong); text-decoration: underline; }
.dependency__identity span, .dependency__pin span, .dependency__available > span { color: var(--ink-faint); font-size: 10.5px; }
.dependency__pin strong { font-size: 11.5px; font-weight: 600; }

.edges {
  margin: 0;
  padding: 0;
  list-style: none;
}

.edges li + li {
  border-top: 1px solid var(--rule);
}

.edge {
  display: flex;
  align-items: center;
  gap: 9px;
  padding: 11px 20px;
}

.edge__other {
  font-size: 13px;
  font-weight: 500;
  color: var(--ink);
  text-decoration: none;
}

.edge__other:hover {
  color: var(--layer-type);
  text-decoration: underline;
}

.edge__spacer {
  flex: 1;
}

.edge__direction {
  color: var(--ink-faint);
  font-size: 11px;
  font-weight: 600;
}

@media (max-width: 600px) {
  .dependency { grid-template-columns: minmax(0, 1fr); }
  .edge { flex-wrap: wrap; }
  .edge__spacer { display: none; }
  .edge__direction { width: 100%; margin-left: 0; }
}

@media (min-width: 601px) and (max-width: 900px) {
  .dependency { grid-template-columns: 1fr 1fr; }
}
</style>
