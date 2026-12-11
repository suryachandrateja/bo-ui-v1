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
const links = ref<api.LinkDefinitionRow[]>([])
const route = useRoute()
const createdTemplate = computed(() => String(route.query.created ?? ''))

onMounted(loadConnections)

async function loadConnections() {
  loading.value = true
  error.value = ''
  try {
    links.value = await api.listLinkDefinitions()
  } catch (caught) {
    error.value = caught instanceof Error ? caught.message : 'We could not load Relationship Definitions.'
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <section class="settings-activity" aria-labelledby="connection-templates-heading">
    <header class="settings-activity__head">
      <div class="settings-activity__heading">
        <RouterLink :to="{ name: 'templates' }" class="settings-back">
          <svg viewBox="0 0 20 20" aria-hidden="true"><path d="m12 5-5 5 5 5" /></svg>
          Design
        </RouterLink>
        <h1 id="connection-templates-heading">Relationship Definitions</h1>
      </div>
      <div class="settings-activity__actions">
        <span class="settings-activity__count" aria-live="polite">
          {{ loading ? 'Loading' : `${links.length} ${links.length === 1 ? 'definition' : 'definitions'}` }}
        </span>
        <RouterLink :to="{ name: 'templates.connections.new' }" class="settings-create-link">
          <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M10 4v12M4 10h12" /></svg>
          New Relationship Definition
        </RouterLink>
      </div>
    </header>

    <p v-if="createdTemplate" class="settings-success" role="status">
      {{ createdTemplate }} was published and is ready to use.
    </p>

    <div v-if="error" class="settings-error" role="alert">
      <span>{{ error }}</span>
      <Btn size="sm" @click="loadConnections">Try again</Btn>
    </div>

    <Panel v-if="!error" flush>
      <p v-if="loading" class="settings-state" role="status">Loading Relationship Definitions…</p>

      <Empty v-else-if="!links.length" title="No Relationship Definitions yet" />

      <table v-else class="settings-table">
        <caption>Relationship Definitions available in Ledger</caption>
        <thead>
          <tr>
            <th scope="col">Relationship</th>
            <th scope="col">Forward wording</th>
            <th scope="col">Reverse wording</th>
            <th scope="col">Version behavior</th>
            <th scope="col">Availability</th>
            <th scope="col">System details</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="link in links" :key="link.name">
            <td data-label="Relationship">
              <RouterLink
                :to="{ name: 'templates.connections.detail', params: { linkDefinition: link.name } }"
                class="settings-table__record-link"
              >
                {{ link.link_name }}
              </RouterLink>
            </td>
            <td data-label="Forward wording">{{ link.forward_label }}</td>
            <td data-label="Reverse wording">{{ link.inverse_label }}</td>
            <td data-label="Version behavior">
              <span class="settings-table__name">{{ link.version_behavior }}</span>
              <span v-if="link.version_behavior === 'Versioned Dependency'" class="settings-table__secondary">
                {{ link.dependent_endpoint }} depends · {{ link.cascade_allowed ? 'cascade allowed' : 'manual adoption' }}
              </span>
            </td>
            <td data-label="Availability">
              <Chip :tone="link.definition_state === 'Published' ? 'published' : 'draft'">
                {{ link.definition_state }}
              </Chip>
            </td>
            <td data-label="System details">
              <details class="settings-system">
                <summary>View details</summary>
                <div class="settings-system__details">
                  <span>Relationship Definition record<code>{{ link.name }}</code></span>
                  <span v-if="link.generated_doctype">
                    Generated document<code>{{ link.generated_doctype }}</code>
                  </span>
                </div>
              </details>
            </td>
          </tr>
        </tbody>
      </table>
    </Panel>
  </section>
</template>

<style src="./settings.css"></style>
