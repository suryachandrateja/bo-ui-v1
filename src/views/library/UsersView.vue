<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { RouterLink } from 'vue-router'

import Btn from '../../components/ui/Btn.vue'
import Chip from '../../components/ui/Chip.vue'
import Empty from '../../components/ui/Empty.vue'
import Panel from '../../components/ui/Panel.vue'
import * as api from '../../lib/api'

const loading = ref(true)
const error = ref('')
const search = ref('')
const users = ref<api.AccessUserRow[]>([])

const visibleUsers = computed(() => {
  const term = search.value.trim().toLowerCase()
  if (!term) return users.value
  return users.value.filter((user) =>
    [user.display_name, user.user, user.user_type, ...user.sources, ...user.capabilities, ...user.scopes].some(
      (value) => value.toLowerCase().includes(term),
    ),
  )
})

onMounted(loadUsers)

async function loadUsers() {
  loading.value = true
  error.value = ''
  try {
    users.value = await api.listAccessUsers()
  } catch (caught) {
    error.value = caught instanceof Error ? caught.message : 'We could not load users.'
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <section class="library-activity" aria-labelledby="library-users-heading">
    <header class="library-activity__head">
      <div class="library-activity__heading">
        <RouterLink :to="{ name: 'library' }" class="library-back">
          <svg viewBox="0 0 20 20" aria-hidden="true"><path d="m12.5 4-6 6 6 6" /></svg>
          Library
        </RouterLink>
        <h1 id="library-users-heading">Users</h1>
      </div>
      <span class="library-activity__count" aria-live="polite">
        {{ loading ? 'Loading' : `${visibleUsers.length} of ${users.length}` }}
      </span>
    </header>

    <div v-if="error" class="library-error" role="alert">
      <span>{{ error }}</span>
      <Btn size="sm" @click="loadUsers">Try again</Btn>
    </div>

    <Panel v-if="!error" flush>
      <div class="library-toolbar">
        <label class="library-toolbar__field" for="user-search">
          <span class="library-toolbar__label">Search</span>
          <span class="library-toolbar__search">
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <circle cx="11" cy="11" r="6.5" />
              <path d="m16 16 4 4" />
            </svg>
            <input
              id="user-search"
              v-model="search"
              type="search"
              placeholder="Find a user"
              autocomplete="off"
              :disabled="loading"
            />
          </span>
        </label>
      </div>

      <p v-if="loading" class="library-state" role="status">Loading users…</p>

      <Empty
        v-else-if="!visibleUsers.length"
        :title="users.length ? 'No users match this search' : 'No users with Ledger access'"
      >
        <button v-if="users.length" type="button" class="library-empty-action" @click="search = ''">
          Clear search
        </button>
      </Empty>

      <table v-else class="library-table">
        <caption>Users with effective Ledger access</caption>
        <thead>
          <tr>
            <th scope="col">User</th>
            <th scope="col">Status</th>
            <th scope="col">Access via</th>
            <th scope="col">Capabilities</th>
            <th scope="col">Scope</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="user in visibleUsers" :key="user.user">
            <td data-label="User">
              <span class="library-table__primary">{{ user.display_name }}</span>
              <span class="library-table__secondary">{{ user.user }}</span>
            </td>
            <td data-label="Status">
              <Chip :tone="user.enabled ? 'published' : 'draft'">
                {{ user.enabled ? 'Enabled' : 'Disabled' }}
              </Chip>
            </td>
            <td data-label="Access via">
              <div class="library-table__chips">
                <Chip v-for="source in user.sources" :key="source">{{ source }}</Chip>
              </div>
            </td>
            <td data-label="Capabilities">
              <div class="library-table__chips">
                <Chip v-for="capability in user.capabilities" :key="capability" tone="kind">
                  {{ capability }}
                </Chip>
              </div>
            </td>
            <td data-label="Scope">
              <span v-for="scope in user.scopes" :key="scope" class="library-table__secondary">
                {{ scope }}
              </span>
            </td>
          </tr>
        </tbody>
      </table>
    </Panel>
  </section>
</template>
