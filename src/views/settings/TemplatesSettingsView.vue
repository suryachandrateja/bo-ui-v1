<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { RouterLink, useRoute } from 'vue-router'

import Btn from '../../components/ui/Btn.vue'
import Chip from '../../components/ui/Chip.vue'
import Empty from '../../components/ui/Empty.vue'
import Panel from '../../components/ui/Panel.vue'
import * as api from '../../lib/api'

const loading = ref(true)
const error = ref('')
const search = ref('')
const collection = ref('')
const types = ref<api.ObjectTypeRow[]>([])
const kinds = ref<api.Kind[]>([])
const route = useRoute()
const createdTemplate = computed(() => String(route.query.created ?? ''))

const collections = computed(() =>
  [...new Set([...kinds.value.map((kind) => kind.name), ...types.value.map((type) => type.object_kind)])].sort(
    (a, b) => a.localeCompare(b),
  ),
)

const visibleTypes = computed(() => {
  const term = search.value.trim().toLowerCase()
  return types.value
    .filter((type) => !collection.value || type.object_kind === collection.value)
    .filter((type) => {
      if (!term) return true
      return [type.type_name, type.object_kind, type.name, type.definition_state].some((value) =>
        value.toLowerCase().includes(term),
      )
    })
    .sort((a, b) => a.type_name.localeCompare(b.type_name))
})

onMounted(loadTemplates)

async function loadTemplates() {
  loading.value = true
  error.value = ''
  try {
    const [typeRows, kindRows] = await Promise.all([api.listObjectTypes(), api.listKinds()])
    types.value = typeRows
    kinds.value = kindRows
  } catch (caught) {
    error.value = caught instanceof Error ? caught.message : 'We could not load templates.'
  } finally {
    loading.value = false
  }
}

function clearFilters() {
  search.value = ''
  collection.value = ''
}

function stateTone(state: api.ObjectTypeRow['definition_state']) {
  if (state === 'Published') return 'published' as const
  if (state === 'Draft') return 'draft' as const
  return 'neutral' as const
}
</script>

<template>
  <section class="settings-activity" aria-labelledby="templates-heading">
    <header class="settings-activity__head">
      <div class="settings-activity__heading">
        <RouterLink :to="{ name: 'templates' }" class="settings-back">
          <svg viewBox="0 0 20 20" aria-hidden="true"><path d="m12 5-5 5 5 5" /></svg>
          Templates
        </RouterLink>
        <h1 id="templates-heading">Business object templates</h1>
      </div>
      <div class="settings-activity__actions">
        <span class="settings-activity__count" aria-live="polite">
          {{ loading ? 'Loading' : `${visibleTypes.length} of ${types.length}` }}
        </span>
        <RouterLink :to="{ name: 'templates.objects.new' }" class="settings-create-link">
          <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M10 4v12M4 10h12" /></svg>
          New template
        </RouterLink>
      </div>
    </header>

    <p v-if="createdTemplate" class="settings-success" role="status">
      {{ createdTemplate }} was published and is ready to use.
    </p>

    <div v-if="error" class="settings-error" role="alert">
      <span>{{ error }}</span>
      <Btn size="sm" @click="loadTemplates">Try again</Btn>
    </div>

    <Panel flush>
      <template v-if="!error">
        <div class="settings-toolbar">
          <label class="settings-toolbar__field" for="template-search">
            <span class="settings-toolbar__label">Search</span>
            <span class="settings-toolbar__search">
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <circle cx="11" cy="11" r="6.5" />
                <path d="m16 16 4 4" />
              </svg>
              <input
                id="template-search"
                v-model="search"
                type="search"
                placeholder="Find a template"
                autocomplete="off"
                :disabled="loading"
              />
            </span>
          </label>

          <fieldset class="settings-filter" :disabled="loading">
            <legend>Collection</legend>
            <div class="settings-filter__options">
              <button
                type="button"
                :aria-pressed="!collection"
                @click="collection = ''"
              >
                All
              </button>
              <button
                v-for="kind in collections"
                :key="kind"
                type="button"
                :aria-pressed="collection === kind"
                @click="collection = kind"
              >
                {{ kind }}
              </button>
            </div>
          </fieldset>

          <button
            v-if="search || collection"
            type="button"
            class="settings-toolbar__clear"
            @click="clearFilters"
          >
            Clear filters
          </button>
        </div>

        <p v-if="loading" class="settings-state" role="status">Loading templates…</p>

        <Empty
          v-else-if="!visibleTypes.length"
          :title="types.length ? 'No templates match these filters' : 'No templates yet'"
        >
          <button v-if="types.length" type="button" class="settings-empty-action" @click="clearFilters">
            Clear filters
          </button>
        </Empty>

        <table v-else class="settings-table">
          <caption>Templates available in Ledger</caption>
          <thead>
            <tr>
              <th scope="col">Template</th>
              <th scope="col">Collection</th>
              <th scope="col">Availability</th>
              <th scope="col">System details</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="type in visibleTypes" :key="type.name">
              <td data-label="Template"><span class="settings-table__name">{{ type.type_name }}</span></td>
              <td data-label="Collection"><Chip tone="kind">{{ type.object_kind }}</Chip></td>
              <td data-label="Availability">
                <Chip :tone="stateTone(type.definition_state)">{{ type.definition_state }}</Chip>
              </td>
              <td data-label="System details">
                <details class="settings-system">
                  <summary>View details</summary>
                  <div class="settings-system__details">
                    <span>Template record<code>{{ type.name }}</code></span>
                    <span v-if="type.generated_doctype">
                      Generated document<code>{{ type.generated_doctype }}</code>
                    </span>
                  </div>
                </details>
              </td>
            </tr>
          </tbody>
        </table>
      </template>
    </Panel>
  </section>
</template>

<style src="./settings.css"></style>
