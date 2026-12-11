<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { RouterLink, useRoute } from 'vue-router'

import AdministrationNav from '../../components/administration/AdministrationNav.vue'
import Btn from '../../components/ui/Btn.vue'
import Chip from '../../components/ui/Chip.vue'
import Empty from '../../components/ui/Empty.vue'
import Panel from '../../components/ui/Panel.vue'
import * as api from '../../lib/api'

const loading = ref(true)
const error = ref('')
const kinds = ref<api.Kind[]>([])
const route = useRoute()
const createdObjectKind = String(route.query.created ?? '')

onMounted(loadCollections)

async function loadCollections() {
  loading.value = true
  error.value = ''
  try {
    kinds.value = await api.listKinds()
  } catch (caught) {
    error.value = caught instanceof Error ? caught.message : 'We could not load supported Object Kinds.'
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <section class="settings-activity" aria-labelledby="collections-heading">
    <AdministrationNav />
    <header class="settings-activity__head">
      <div class="settings-activity__heading">
        <p class="eyebrow">Administration</p>
        <h1 id="collections-heading">Supported Object Kinds</h1>
      </div>
      <div class="settings-activity__actions">
        <span class="settings-activity__count" aria-live="polite">
          {{ loading ? 'Loading' : `${kinds.length} ${kinds.length === 1 ? 'Object Kind' : 'Object Kinds'}` }}
        </span>
        <RouterLink :to="{ name: 'administration.object-kinds.new' }" class="settings-create-link">
          <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M10 4v12M4 10h12" /></svg>
          New Object Kind
        </RouterLink>
      </div>
    </header>

    <p v-if="createdObjectKind" class="settings-success" role="status">
      {{ createdObjectKind }} is ready for Object Types.
    </p>

    <div v-if="error" class="settings-error" role="alert">
      <span>{{ error }}</span>
      <Btn size="sm" @click="loadCollections">Try again</Btn>
    </div>

    <Panel v-if="!error" flush>
      <p v-if="loading" class="settings-state" role="status">Loading Object Kinds…</p>

      <Empty v-else-if="!kinds.length" title="No supported Object Kinds yet">
        <RouterLink :to="{ name: 'administration.object-kinds.new' }" class="settings-empty-action">
          Create the first Object Kind
        </RouterLink>
      </Empty>

      <table v-else class="settings-table">
        <caption>Object Kinds supported by this Ledger deployment</caption>
        <thead>
          <tr>
            <th scope="col">Object Kind</th>
            <th scope="col">Business meaning</th>
            <th scope="col">Availability</th>
            <th scope="col">Origin</th>
            <th scope="col">System details</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="kind in kinds" :key="kind.name">
            <td data-label="Object Kind"><span class="settings-table__name">{{ kind.kind_name }}</span></td>
            <td data-label="Business meaning">{{ kind.description || 'No description provided.' }}</td>
            <td data-label="Availability">
              <Chip :tone="kind.enabled ? 'allow' : 'neutral'">{{ kind.enabled ? 'Enabled' : 'Disabled' }}</Chip>
            </td>
            <td data-label="Origin">{{ kind.is_provisioned ? 'Provided by Ledger' : 'Created here' }}</td>
            <td data-label="System details">
              <details class="settings-system">
                <summary>View details</summary>
                <div class="settings-system__details">
                  <span>Object Kind code<code>{{ kind.name }}</code></span>
                  <span>Definition state<code>{{ kind.definition_state }}</code></span>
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
