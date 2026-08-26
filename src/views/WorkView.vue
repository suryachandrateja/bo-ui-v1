<script setup lang="ts">
/**
 * Default destination. Answers what needs attention before asking anyone to
 * pick a business object type -- which is the mistake the previous interface
 * made by putting the backend hierarchy in the sidebar.
 */
import { onMounted, ref } from 'vue'
import { RouterLink } from 'vue-router'

import Chip from '../components/ui/Chip.vue'
import Empty from '../components/ui/Empty.vue'
import Identifier from '../components/ui/Identifier.vue'
import Panel from '../components/ui/Panel.vue'
import * as api from '../lib/api'
import { useSession } from '../stores/session'

const session = useSession()
const loading = ref(true)
const error = ref('')
const drafts = ref<Awaited<ReturnType<typeof api.listOpenDrafts>>>([])
const nodes = ref<api.NodeRow[]>([])
const types = ref<api.ObjectTypeRow[]>([])

onMounted(async () => {
  try {
    const [draftRows, nodeRows, typeRows] = await Promise.all([
      api.listOpenDrafts(),
      api.listNodes(),
      api.listObjectTypes(),
    ])
    drafts.value = draftRows
    nodes.value = nodeRows
    types.value = typeRows
  } catch (caught) {
    error.value = caught instanceof Error ? caught.message : 'Could not load your work.'
  } finally {
    loading.value = false
  }
})

const nodeName = (name: string) =>
  nodes.value.find((node) => node.name === name)?.display_name ?? name

const unpublishedTypes = () => types.value.filter((type) => type.definition_state === 'Draft')
</script>

<template>
  <div class="work">
    <header class="work__head">
      <p class="eyebrow">Work</p>
      <h1>What needs attention</h1>
    </header>

    <p v-if="error" class="work__error" role="alert">{{ error }}</p>

    <div class="work__stats">
      <div class="stat">
        <span class="stat__value tnum mono">{{ nodes.length }}</span>
        <span class="eyebrow">Named objects</span>
      </div>
      <div class="stat">
        <span class="stat__value tnum mono">{{ drafts.length }}</span>
        <span class="eyebrow">Open drafts</span>
      </div>
      <div class="stat">
        <span class="stat__value tnum mono">{{ types.length }}</span>
        <span class="eyebrow">Object types</span>
      </div>
      <div class="stat">
        <span class="stat__value tnum mono">{{ session.kinds.length }}</span>
        <span class="eyebrow">Object kinds</span>
      </div>
    </div>

    <Panel
      title="Drafts in progress"
      note="Authored content that has not been published. Published content stays in force until it is."
      flush
    >
      <Empty
        v-if="!loading && !drafts.length"
        title="No open drafts"
        hint="Editing a named object creates a draft. Nothing is in flight right now."
      />
      <ul v-else class="rows">
        <li v-for="draft in drafts" :key="draft.name">
          <RouterLink :to="{ name: 'object.content', params: { node: draft.node } }" class="row">
            <div class="row__main">
              <span class="row__title">{{ nodeName(draft.node) }}</span>
              <span class="row__sub">{{ draft.object_type }}</span>
            </div>
            <Chip tone="draft">Draft {{ draft.revision_number }}</Chip>
            <Identifier :value="draft.node" truncate />
          </RouterLink>
        </li>
      </ul>
    </Panel>

    <Panel
      title="Types not yet published"
      note="A Draft Type revision cannot be used by any named object until it is published."
      flush
    >
      <Empty v-if="!loading && !unpublishedTypes().length" title="Every Object Type is published" />
      <ul v-else class="rows">
        <li v-for="type in unpublishedTypes()" :key="type.name">
          <div class="row row--static">
            <div class="row__main">
              <span class="row__title">{{ type.type_name }}</span>
              <span class="row__sub">{{ type.name }}</span>
            </div>
            <Chip tone="kind">{{ type.object_kind }}</Chip>
            <Chip tone="draft">Draft</Chip>
          </div>
        </li>
      </ul>
    </Panel>
  </div>
</template>

<style scoped>
.work {
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.work__head h1 {
  font-size: 22px;
  margin-top: 4px;
}

.work__error {
  padding: 10px 13px;
  border-radius: var(--radius);
  background: var(--block-wash);
  border: 1px solid var(--block-rule);
  color: var(--block);
  font-size: 12.5px;
}

.work__stats {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(140px, 1fr));
  gap: 12px;
}

.stat {
  display: flex;
  flex-direction: column;
  gap: 3px;
  padding: 14px 16px;
  background: var(--surface);
  border: 1px solid var(--rule);
  border-radius: var(--radius-lg);
}

.stat__value {
  font-size: 22px;
  font-weight: 700;
  letter-spacing: -0.02em;
}

.rows {
  margin: 0;
  padding: 0;
  list-style: none;
}

.rows li + li {
  border-top: 1px solid var(--rule);
}

.row {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 11px 20px;
  text-decoration: none;
  color: inherit;
  transition: background var(--duration) var(--ease);
}

.row:hover:not(.row--static) {
  background: var(--surface-hover);
}

.row__main {
  flex: 1;
  min-width: 0;
}

.row__title {
  display: block;
  font-size: 13px;
  font-weight: 500;
}

.row__sub {
  display: block;
  font-family: var(--font-mono);
  font-size: 11px;
  color: var(--ink-faint);
}
</style>
