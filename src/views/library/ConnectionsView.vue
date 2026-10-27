<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { RouterLink } from 'vue-router'

import Btn from '../../components/ui/Btn.vue'
import Chip from '../../components/ui/Chip.vue'
import Empty from '../../components/ui/Empty.vue'
import Panel from '../../components/ui/Panel.vue'
import * as api from '../../lib/api'

const loading = ref(true)
const loadingMore = ref(false)
const error = ref('')
const pageError = ref('')
const search = ref('')
const connections = ref<api.ConnectionRow[]>([])
const nextCursor = ref<string | null>(null)

const visibleConnections = computed(() => {
  const term = search.value.trim().toLowerCase()
  if (!term) return connections.value
  return connections.value.filter((connection) =>
    [
      connection.source_name,
      connection.source_kind,
      connection.source_type,
      connection.relationship,
      connection.connection_name,
      connection.target_name,
      connection.target_kind,
      connection.target_type,
      connection.qualifier_name ?? '',
    ].some((value) => value.toLowerCase().includes(term)),
  )
})

onMounted(loadConnections)

async function loadConnections() {
  loading.value = true
  error.value = ''
  pageError.value = ''
  try {
    const page = await api.listConnections()
    connections.value = page.items
    nextCursor.value = page.next_cursor
  } catch (caught) {
    error.value = caught instanceof Error ? caught.message : 'We could not load connections.'
  } finally {
    loading.value = false
  }
}

async function loadMore() {
  if (!nextCursor.value || loadingMore.value) return
  loadingMore.value = true
  pageError.value = ''
  try {
    const page = await api.listConnections(nextCursor.value)
    const existing = new Set(connections.value.map((connection) => `${connection.link_definition}:${connection.link}`))
    connections.value.push(
      ...page.items.filter(
        (connection) => !existing.has(`${connection.link_definition}:${connection.link}`),
      ),
    )
    nextCursor.value = page.next_cursor
  } catch (caught) {
    pageError.value = caught instanceof Error ? caught.message : 'More connections could not be loaded.'
  } finally {
    loadingMore.value = false
  }
}

function effectivePeriod(connection: api.ConnectionRow) {
  if (connection.effective_from && connection.effective_to) {
    return `${connection.effective_from} – ${connection.effective_to}`
  }
  if (connection.effective_from) return `From ${connection.effective_from}`
  if (connection.effective_to) return `Until ${connection.effective_to}`
  return 'Always'
}
</script>

<template>
  <section class="library-activity" aria-labelledby="library-connections-heading">
    <header class="library-activity__head">
      <div class="library-activity__heading">
        <RouterLink :to="{ name: 'landscape' }" class="library-back">
          <svg viewBox="0 0 20 20" aria-hidden="true"><path d="m12.5 4-6 6 6 6" /></svg>
          Landscape
        </RouterLink>
        <h1 id="library-connections-heading">Connections</h1>
      </div>
      <span class="library-activity__count" aria-live="polite">
        {{ loading ? 'Loading' : `${visibleConnections.length} shown · ${connections.length} loaded` }}
      </span>
    </header>

    <div v-if="error" class="library-error" role="alert">
      <span>{{ error }}</span>
      <Btn size="sm" @click="loadConnections">Try again</Btn>
    </div>

    <Panel v-if="!error" flush>
      <div class="library-toolbar">
        <label class="library-toolbar__field" for="connection-search">
          <span class="library-toolbar__label">Search</span>
          <span class="library-toolbar__search">
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <circle cx="11" cy="11" r="6.5" />
              <path d="m16 16 4 4" />
            </svg>
            <input
              id="connection-search"
              v-model="search"
              type="search"
              placeholder="Find a connection"
              autocomplete="off"
              :disabled="loading"
            />
          </span>
        </label>
      </div>

      <p v-if="loading" class="library-state" role="status">Loading connections…</p>

      <Empty
        v-else-if="!visibleConnections.length"
        :title="connections.length ? 'No connections match this search' : 'No connections yet'"
      >
        <button v-if="connections.length" type="button" class="library-empty-action" @click="search = ''">
          Clear search
        </button>
      </Empty>

      <table v-else class="library-table">
        <caption>Connections between business objects</caption>
        <thead>
          <tr>
            <th scope="col">Source</th>
            <th scope="col">Relationship</th>
            <th scope="col">Target</th>
            <th scope="col">Qualifier</th>
            <th scope="col">Version behavior</th>
            <th scope="col">Effective period</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="connection in visibleConnections" :key="`${connection.link_definition}:${connection.link}`">
            <td data-label="Source">
              <RouterLink
                :to="{ name: 'object.content', params: { node: connection.source } }"
                class="library-table__primary"
              >
                {{ connection.source_name }}
              </RouterLink>
              <Chip tone="kind">{{ connection.source_kind }}</Chip>
            </td>
            <td data-label="Relationship">
              <span class="library-table__primary">{{ connection.relationship }}</span>
              <span class="library-table__secondary">{{ connection.connection_name }}</span>
            </td>
            <td data-label="Target">
              <RouterLink
                :to="{ name: 'object.content', params: { node: connection.target } }"
                class="library-table__primary"
              >
                {{ connection.target_name }}
              </RouterLink>
              <Chip tone="kind">{{ connection.target_kind }}</Chip>
            </td>
            <td data-label="Qualifier">
              <RouterLink
                v-if="connection.qualifier"
                :to="{ name: 'object.content', params: { node: connection.qualifier } }"
                class="library-table__primary"
              >
                {{ connection.qualifier_name || connection.qualifier }}
              </RouterLink>
              <span v-else class="library-table__empty">—</span>
            </td>
            <td data-label="Version behavior">
              <Chip :tone="connection.version_behavior === 'Versioned Dependency' ? 'warn' : 'neutral'">
                {{ connection.version_behavior || 'Reference' }}
              </Chip>
              <span v-if="connection.provider_revision" class="library-table__secondary">
                Pinned to {{ connection.provider_revision }}
              </span>
            </td>
            <td data-label="Effective period">{{ effectivePeriod(connection) }}</td>
          </tr>
        </tbody>
      </table>

      <div v-if="nextCursor || pageError" class="library-pagination">
        <p v-if="pageError" role="alert">{{ pageError }}</p>
        <Btn v-if="nextCursor" size="sm" :disabled="loadingMore" @click="loadMore">
          {{ loadingMore ? 'Loading…' : 'Load more' }}
        </Btn>
      </div>
    </Panel>
  </section>
</template>
