<script setup lang="ts">
/**
 * Both business-facing views of a relationship set.
 *
 * An edge is stored once, in its Definition's canonical direction. Downstream
 * and upstream below are read from the same records -- the inverse is never a
 * second row, which is why a relationship can never disagree with itself.
 */
import { onMounted, ref, watch } from 'vue'
import { RouterLink } from 'vue-router'

import Btn from '../../components/ui/Btn.vue'
import Chip from '../../components/ui/Chip.vue'
import Empty from '../../components/ui/Empty.vue'
import Panel from '../../components/ui/Panel.vue'
import * as api from '../../lib/api'

const props = defineProps<{ node: string }>()
const emit = defineEmits<{ changed: [] }>()

const loading = ref(true)
const error = ref('')
const outbound = ref<api.EdgeView[]>([])
const inbound = ref<api.EdgeView[]>([])
const dependencies = ref<api.DependencyView | null>(null)
const adopting = ref('')
const notice = ref('')

async function load() {
  loading.value = true
  error.value = ''
  try {
    const [result, dependencyResult] = await Promise.all([
      api.traverse(props.node),
      api.getDependencies(props.node),
    ])
    outbound.value = result.outbound
    inbound.value = result.inbound
    dependencies.value = dependencyResult
  } catch (caught) {
    error.value = caught instanceof Error ? caught.message : 'We could not load this item’s connections.'
  } finally {
    loading.value = false
  }
}

async function adopt(dependency: api.DependencyRow) {
  if (!dependency.available_revision) return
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

    <Panel
      v-if="dependencies?.items.length"
      title="Versioned dependencies"
      :note="dependencies.is_draft ? 'Pins shown for the open draft.' : 'Pins used by the active revision.'"
      flush
    >
      <template #actions><Chip>{{ dependencies.items.length }}</Chip></template>
      <ul class="dependency-list">
        <li v-for="dependency in dependencies.items" :key="dependency.name" class="dependency">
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
            :disabled="Boolean(adopting) && adopting !== dependency.name"
            @click="adopt(dependency)"
          >
            Adopt in draft
          </Btn>
        </li>
      </ul>
    </Panel>

    <Panel title="This item connects to" note="Related business items that this item references." flush>
      <template #actions><Chip>{{ outbound.length }}</Chip></template>
      <Empty v-if="!loading && !outbound.length" title="No connected items yet" />
      <ul v-else class="edges">
        <li v-for="edge in outbound" :key="edge.link">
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
      <template #actions><Chip>{{ inbound.length }}</Chip></template>
      <Empty v-if="!loading && !inbound.length" title="No items connect here yet" />
      <ul v-else class="edges">
        <li v-for="edge in inbound" :key="edge.link">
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
