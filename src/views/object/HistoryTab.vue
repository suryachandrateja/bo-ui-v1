<script setup lang="ts">
/**
 * Content history as a timeline.
 *
 * Published revisions are immutable evidence, so the emphasis is on what was in
 * force when, and the checksum that proves it has not changed since.
 */
import { onMounted, ref, watch } from 'vue'

import Chip from '../../components/ui/Chip.vue'
import Empty from '../../components/ui/Empty.vue'
import Identifier from '../../components/ui/Identifier.vue'
import Panel from '../../components/ui/Panel.vue'
import * as api from '../../lib/api'

const props = defineProps<{ node: string }>()

const loading = ref(true)
const error = ref('')
const view = ref<api.ContentView | null>(null)

async function load() {
  loading.value = true
  error.value = ''
  try {
    view.value = await api.getContent(props.node)
  } catch (caught) {
    error.value = caught instanceof Error ? caught.message : 'Could not load history.'
  } finally {
    loading.value = false
  }
}

onMounted(load)
watch(() => props.node, load)
</script>

<template>
  <Panel title="Content revisions" note="Published revisions are immutable history and stay explainable." flush>
    <p v-if="error" class="hist__error" role="alert">{{ error }}</p>
    <Empty
      v-else-if="!loading && !view?.history.length"
      title="No content revisions yet"
      hint="Editing this object creates its first draft."
    />
    <ol v-else class="timeline">
      <li v-for="entry in view?.history ?? []" :key="entry.name" class="tl">
        <span class="tl__dot" :class="`tl__dot--${entry.content_state.toLowerCase()}`" aria-hidden="true" />
        <div class="tl__body">
          <div class="tl__head">
            <span class="tl__num tnum mono">r{{ entry.revision_number }}</span>
            <Chip :tone="entry.content_state === 'Published' ? 'published' : 'draft'">
              {{ entry.content_state }}
            </Chip>
            <span v-if="entry.published_at" class="tl__when tnum">{{ entry.published_at }}</span>
            <span v-if="entry.published_by" class="tl__who">{{ entry.published_by }}</span>
          </div>
          <div class="tl__ids">
            <Identifier :value="entry.name" label="Revision" truncate />
            <Identifier :value="entry.type_revision" label="Validated against" truncate />
            <Identifier v-if="entry.content_checksum" :value="entry.content_checksum" label="Checksum" truncate />
          </div>
        </div>
      </li>
    </ol>
  </Panel>
</template>

<style scoped>
.hist__error {
  margin: 20px;
  padding: 10px 13px;
  border-radius: var(--radius);
  background: var(--block-wash);
  border: 1px solid var(--block-rule);
  color: var(--block);
  font-size: 12.5px;
}

.timeline {
  margin: 0;
  padding: 8px 20px 16px;
  list-style: none;
}

.tl {
  position: relative;
  display: flex;
  gap: 14px;
  padding: 12px 0;
}

.tl:not(:last-child)::before {
  content: '';
  position: absolute;
  left: 4px;
  top: 26px;
  bottom: -4px;
  width: 1px;
  background: var(--rule);
}

.tl__dot {
  flex: none;
  width: 9px;
  height: 9px;
  margin-top: 6px;
  border-radius: 50%;
  border: 2px solid var(--surface);
  background: var(--state-draft);
  box-shadow: 0 0 0 1px var(--rule-strong);
}

.tl__dot--published {
  background: var(--state-published);
}

.tl__head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.tl__num {
  font-size: 12.5px;
  font-weight: 700;
}

.tl__when,
.tl__who {
  font-size: 11.5px;
  color: var(--ink-faint);
}

.tl__ids {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
  margin-top: 7px;
}
</style>
