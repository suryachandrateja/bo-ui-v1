<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { RouterLink } from 'vue-router'

import LandscapeNav from '../../components/landscape/LandscapeNav.vue'
import Btn from '../../components/ui/Btn.vue'
import Chip from '../../components/ui/Chip.vue'
import Empty from '../../components/ui/Empty.vue'
import Panel from '../../components/ui/Panel.vue'
import * as api from '../../lib/api'

const loading = ref(true)
const error = ref('')
const search = ref('')
const changeSets = ref<api.ChangeSet[]>([])

const visible = computed(() => {
  const term = search.value.trim().toLowerCase()
  if (!term) return changeSets.value
  return changeSets.value.filter((set) =>
    [set.title, set.root_name, set.state, set.reason ?? '', set.name].some((value) =>
      value.toLowerCase().includes(term),
    ),
  )
})

function tone(state: api.ChangeSet['state']) {
  if (state === 'Active') return 'published' as const
  if (state === 'Approved') return 'allow' as const
  if (state === 'Scheduled' || state === 'Prepared') return 'warn' as const
  if (state === 'Failed' || state === 'Withdrawn') return 'block' as const
  return 'draft' as const
}

async function load() {
  loading.value = true
  error.value = ''
  try {
    changeSets.value = await api.listChangeSets()
  } catch (caught) {
    error.value = caught instanceof Error ? caught.message : 'We could not load change sets.'
  } finally {
    loading.value = false
  }
}

onMounted(load)
</script>

<template>
  <section class="library-activity" aria-labelledby="change-sets-heading">
    <LandscapeNav />
    <header class="library-activity__head">
      <div class="library-activity__heading">
        <RouterLink :to="{ name: 'landscape' }" class="library-back">
          <svg viewBox="0 0 20 20" aria-hidden="true"><path d="m12.5 4-6 6 6 6" /></svg>
          Landscape
        </RouterLink>
        <h1 id="change-sets-heading">Change sets</h1>
      </div>
      <span class="library-activity__count" aria-live="polite">
        {{ loading ? 'Loading' : `${visible.length} of ${changeSets.length}` }}
      </span>
    </header>

    <div v-if="error" class="library-error" role="alert">
      <span>{{ error }}</span><Btn size="sm" @click="load">Try again</Btn>
    </div>

    <Panel v-if="!error" flush>
      <div class="library-toolbar">
        <label class="library-toolbar__field" for="change-set-search">
          <span class="library-toolbar__label">Search</span>
          <span class="library-toolbar__search">
            <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5" /><path d="m16 16 4 4" /></svg>
            <input id="change-set-search" v-model="search" type="search" placeholder="Find a change set" autocomplete="off" />
          </span>
        </label>
      </div>
      <p v-if="loading" class="library-state" role="status">Loading change sets…</p>
      <Empty
        v-else-if="!visible.length"
        :title="changeSets.length ? 'No change sets match this search' : 'No change sets yet'"
        hint="Start one from an approved or active business-object revision."
      />
      <table v-else class="library-table">
        <caption>Governed multi-object changes</caption>
        <thead><tr><th scope="col">Change set</th><th scope="col">Root item</th><th scope="col">Items</th><th scope="col">Change-set state</th><th scope="col">Updated</th></tr></thead>
        <tbody>
          <tr v-for="set in visible" :key="set.name">
            <td data-label="Change set">
              <RouterLink :to="{ name: 'landscape.change-sets.detail', params: { changeSetId: set.name } }" class="library-table__primary">{{ set.title }}</RouterLink>
              <span class="library-table__secondary">{{ set.reason || set.name }}</span>
            </td>
            <td data-label="Root item">{{ set.root_name }}</td>
            <td data-label="Items">{{ set.items.filter((item) => item.included).length }} included</td>
            <td data-label="Change-set state"><Chip :tone="tone(set.state)">{{ set.state }}</Chip></td>
            <td data-label="Updated">{{ set.modified }}</td>
          </tr>
        </tbody>
      </table>
    </Panel>
  </section>
</template>

<style src="./library.css"></style>
