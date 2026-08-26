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

import Chip from '../../components/ui/Chip.vue'
import Empty from '../../components/ui/Empty.vue'
import Identifier from '../../components/ui/Identifier.vue'
import Panel from '../../components/ui/Panel.vue'
import * as api from '../../lib/api'

const props = defineProps<{ node: string }>()

const loading = ref(true)
const error = ref('')
const outbound = ref<api.EdgeView[]>([])
const inbound = ref<api.EdgeView[]>([])

async function load() {
  loading.value = true
  error.value = ''
  try {
    const result = await api.traverse(props.node)
    outbound.value = result.outbound
    inbound.value = result.inbound
  } catch (caught) {
    error.value = caught instanceof Error ? caught.message : 'Could not traverse relationships.'
  } finally {
    loading.value = false
  }
}

onMounted(load)
watch(() => props.node, load)
</script>

<template>
  <div class="rel">
    <p v-if="error" class="rel__error" role="alert">{{ error }}</p>

    <Panel title="Downstream" note="Relationships this object originates." flush>
      <template #actions><Chip mono>{{ outbound.length }}</Chip></template>
      <Empty v-if="!loading && !outbound.length" title="No outbound relationships" />
      <ul v-else class="edges">
        <li v-for="edge in outbound" :key="edge.link">
          <div class="edge">
            <Chip mono tone="kind">{{ edge.label }}</Chip>
            <RouterLink :to="{ name: 'object', params: { node: edge.other } }" class="edge__other">
              {{ edge.other_name || edge.other }}
            </RouterLink>
            <Chip v-if="edge.other_kind" tone="neutral">{{ edge.other_kind }}</Chip>
            <span class="edge__spacer" />
            <Identifier :value="edge.link_definition" label="Definition" truncate />
          </div>
        </li>
      </ul>
    </Panel>

    <Panel title="Upstream" note="Relationships that point at this object. Read from the same stored edges." flush>
      <template #actions><Chip mono>{{ inbound.length }}</Chip></template>
      <Empty v-if="!loading && !inbound.length" title="No inbound relationships" />
      <ul v-else class="edges">
        <li v-for="edge in inbound" :key="edge.link">
          <div class="edge">
            <Chip mono tone="kind">{{ edge.label }}</Chip>
            <RouterLink :to="{ name: 'object', params: { node: edge.other } }" class="edge__other">
              {{ edge.other_name || edge.other }}
            </RouterLink>
            <Chip v-if="edge.other_kind" tone="neutral">{{ edge.other_kind }}</Chip>
            <span class="edge__spacer" />
            <Identifier :value="edge.link_definition" label="Definition" truncate />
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
</style>
