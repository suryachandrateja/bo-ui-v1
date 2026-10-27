<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { RouterLink } from 'vue-router'

import Btn from '../../components/ui/Btn.vue'
import Chip from '../../components/ui/Chip.vue'
import ChoiceSelect from '../../components/ui/ChoiceSelect.vue'
import Empty from '../../components/ui/Empty.vue'
import Panel from '../../components/ui/Panel.vue'
import * as api from '../../lib/api'

const loading = ref(true)
const error = ref('')
const search = ref('')
const typeFilter = ref('')
const statusFilter = ref('')
const sourceFilter = ref('')
const identities = ref<api.IdentityRow[]>([])

const identityTypes: Array<{ value: api.IdentityType; label: string; note: string }> = [
  { value: 'Person', label: 'People', note: 'Human operators' },
  { value: 'Managed Agent', label: 'Managed agents', note: 'Accountable automation' },
  { value: 'Service Account', label: 'Service accounts', note: 'System integrations' },
]

const statusOptions = [
  { value: 'enabled', label: 'Active' },
  { value: 'disabled', label: 'Inactive' },
]

const capabilityLabels: Record<api.AccessCapability, string> = {
  read: 'View',
  author: 'Create and edit',
  publish: 'Publish',
  govern: 'Manage access',
}

const sourceOptions = [
  { value: 'Frappe', label: 'System directory' },
  { value: 'Ledger', label: 'Ledger' },
]

const visibleIdentities = computed(() => {
  const term = search.value.trim().toLowerCase()
  return identities.value.filter((identity) => {
    if (typeFilter.value && identity.identity_type !== typeFilter.value) return false
    if (statusFilter.value === 'enabled' && !identity.enabled) return false
    if (statusFilter.value === 'disabled' && identity.enabled) return false
    if (sourceFilter.value && identity.source !== sourceFilter.value) return false
    if (!term) return true
    return [
      identity.display_name,
      identity.identifier,
      identity.identity_type,
      identity.owner_or_team ?? '',
      sourceLabel(identity.source),
      ...identity.capabilities,
      ...identity.scopes,
    ].some((value) => value.toLowerCase().includes(term))
  })
})

const hasFilters = computed(
  () => Boolean(search.value || typeFilter.value || statusFilter.value || sourceFilter.value),
)

onMounted(loadIdentities)

async function loadIdentities() {
  loading.value = true
  error.value = ''
  try {
    identities.value = await api.listIdentities()
  } catch (caught) {
    error.value = caught instanceof Error ? caught.message : 'We could not load identities.'
  } finally {
    loading.value = false
  }
}

function typeCount(type: api.IdentityType) {
  return identities.value.filter((identity) => identity.identity_type === type).length
}

function toggleType(type: api.IdentityType) {
  typeFilter.value = typeFilter.value === type ? '' : type
}

function clearFilters() {
  search.value = ''
  typeFilter.value = ''
  statusFilter.value = ''
  sourceFilter.value = ''
}

function accessSummary(identity: api.IdentityRow) {
  const capability = identity.capabilities.at(-1)
  if (!capability) return 'No Ledger access'
  const scopes = identity.scopes.length
  return `${capabilityLabels[capability]} · ${scopes} ${scopes === 1 ? 'scope' : 'scopes'}`
}

function formatDate(value?: string | null) {
  if (!value) return 'No activity'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(date)
}

function sourceLabel(source: api.IdentityRow['source']) {
  return source === 'Frappe' ? 'System directory' : 'Ledger'
}
</script>

<template>
  <section class="library-activity identity-directory" aria-labelledby="identity-directory-heading">
    <header class="library-activity__head identity-directory__head">
      <div class="library-activity__heading">
        <RouterLink :to="{ name: 'landscape' }" class="library-back">
          <svg viewBox="0 0 20 20" aria-hidden="true"><path d="m12.5 4-6 6 6 6" /></svg>
          Landscape
        </RouterLink>
        <h1 id="identity-directory-heading">Identity &amp; access</h1>
      </div>
      <div class="identity-directory__actions">
        <span class="library-activity__count" aria-live="polite">
          {{ loading ? 'Loading' : `${visibleIdentities.length} of ${identities.length}` }}
        </span>
        <RouterLink :to="{ name: 'library.identities.new' }" class="identity-primary-link">
          <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M10 4v12M4 10h12" /></svg>
          Add identity
        </RouterLink>
      </div>
    </header>

    <div v-if="error" class="library-error" role="alert">
      <span>{{ error }}</span>
      <Btn size="sm" @click="loadIdentities">Try again</Btn>
    </div>

    <template v-else>
      <div class="identity-type-grid" aria-label="Filter identities by type">
        <button
          v-for="type in identityTypes"
          :key="type.value"
          type="button"
          class="identity-type-card"
          :class="{ 'identity-type-card--active': typeFilter === type.value }"
          :aria-pressed="typeFilter === type.value"
          :disabled="loading"
          @click="toggleType(type.value)"
        >
          <span class="identity-type-card__mark" aria-hidden="true">
            <svg v-if="type.value === 'Person'" viewBox="0 0 24 24">
              <circle cx="12" cy="8" r="3.5" />
              <path d="M5.5 20c.4-4 2.6-6 6.5-6s6.1 2 6.5 6" />
            </svg>
            <svg v-else-if="type.value === 'Managed Agent'" viewBox="0 0 24 24">
              <rect x="4" y="6" width="16" height="13" rx="3" />
              <path d="M9 11h.01M15 11h.01M8.5 15h7M12 3v3" />
            </svg>
            <svg v-else viewBox="0 0 24 24">
              <rect x="4" y="4" width="16" height="6" rx="2" />
              <rect x="4" y="14" width="16" height="6" rx="2" />
              <path d="M8 7h.01M8 17h.01" />
            </svg>
          </span>
          <span class="identity-type-card__copy">
            <strong>{{ type.label }}</strong>
            <small>{{ type.note }}</small>
          </span>
          <span class="identity-type-card__count tnum">{{ loading ? '—' : typeCount(type.value) }}</span>
        </button>
      </div>

      <Panel flush>
        <div class="library-toolbar identity-toolbar">
          <label class="library-toolbar__field identity-toolbar__search" for="identity-search">
            <span class="library-toolbar__label">Search</span>
            <span class="library-toolbar__search">
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <circle cx="11" cy="11" r="6.5" />
                <path d="m16 16 4 4" />
              </svg>
              <input
                id="identity-search"
                v-model="search"
                type="search"
                placeholder="Find an identity"
                autocomplete="off"
                :disabled="loading"
              />
            </span>
          </label>

          <label class="identity-toolbar__filter" for="identity-status-filter">
            <span class="library-toolbar__label">Status</span>
            <ChoiceSelect
              id="identity-status-filter"
              v-model="statusFilter"
              :options="statusOptions"
              placeholder="All statuses"
              compact
              :disabled="loading"
            />
          </label>

          <label class="identity-toolbar__filter" for="identity-source-filter">
            <span class="library-toolbar__label">Source</span>
            <ChoiceSelect
              id="identity-source-filter"
              v-model="sourceFilter"
              :options="sourceOptions"
              placeholder="All sources"
              compact
              :disabled="loading"
            />
          </label>

          <button v-if="hasFilters" type="button" class="identity-toolbar__clear" @click="clearFilters">
            Clear filters
          </button>
        </div>

        <p v-if="loading" class="library-state" role="status">Loading identities…</p>

        <Empty
          v-else-if="!visibleIdentities.length"
          :title="identities.length ? 'No identities match these filters' : 'No identities yet'"
        >
          <button v-if="hasFilters" type="button" class="library-empty-action" @click="clearFilters">
            Clear filters
          </button>
          <RouterLink v-else :to="{ name: 'library.identities.new' }" class="library-empty-action">
            Add the first identity
          </RouterLink>
        </Empty>

        <table v-else class="library-table identity-table">
          <caption>Ledger identity directory</caption>
          <thead>
            <tr>
              <th scope="col">Identity</th>
              <th scope="col">Type</th>
              <th scope="col">Owner / team</th>
              <th scope="col">Status</th>
              <th scope="col">Access</th>
              <th scope="col">Source</th>
              <th scope="col">Last activity</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="identity in visibleIdentities" :key="identity.identity_id">
              <td data-label="Identity">
                <RouterLink
                  :to="{ name: 'library.identities.detail', params: { identityId: identity.identity_id } }"
                  class="library-table__primary"
                >
                  {{ identity.display_name }}
                </RouterLink>
                <span class="library-table__secondary mono">{{ identity.identifier }}</span>
              </td>
              <td data-label="Type"><Chip tone="kind">{{ identity.identity_type }}</Chip></td>
              <td data-label="Owner / team">
                <span :class="identity.owner_or_team ? '' : 'library-table__empty'">
                  {{ identity.owner_or_team || 'Not assigned' }}
                </span>
              </td>
              <td data-label="Status">
                <Chip :tone="identity.enabled ? 'published' : 'draft'">
                  {{ identity.enabled ? 'Active' : 'Inactive' }}
                </Chip>
              </td>
              <td data-label="Access">
                <span :class="identity.capabilities.length ? '' : 'library-table__empty'">
                  {{ accessSummary(identity) }}
                </span>
              </td>
              <td data-label="Source">{{ sourceLabel(identity.source) }}</td>
              <td data-label="Last activity" class="tnum">{{ formatDate(identity.last_activity) }}</td>
            </tr>
          </tbody>
        </table>
      </Panel>
    </template>
  </section>
</template>
