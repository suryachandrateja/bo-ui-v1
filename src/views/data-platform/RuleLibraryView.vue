<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'

import DataPlatformNav from '../../components/data-platform/DataPlatformNav.vue'
import Btn from '../../components/ui/Btn.vue'
import Chip from '../../components/ui/Chip.vue'
import ChoiceSelect from '../../components/ui/ChoiceSelect.vue'
import Empty from '../../components/ui/Empty.vue'
import * as dataPlatform from '../../lib/dataPlatformApi'

const route = useRoute()
const router = useRouter()
const loading = ref(true)
const error = ref('')
const catalog = ref<dataPlatform.RuleCatalog | null>(null)
const search = ref(String(route.query.q ?? ''))
const state = ref(String(route.query.state ?? 'Published'))
const kind = ref(String(route.query.kind ?? ''))
let requestId = 0

const stateOptions = [
  { value: 'All', label: 'All states' },
  { value: 'Published', label: 'Published' },
  { value: 'Draft', label: 'Draft' },
  { value: 'Retired', label: 'Retired' },
]
const kindOptions = [
  { value: 'Rule', label: 'Rule' },
  { value: 'Rollup', label: 'Rollup' },
  { value: 'Measure', label: 'Measure' },
]
const resultLabel = computed(() => {
  const count = catalog.value?.rules.length ?? 0
  return `${count} ${count === 1 ? 'rule version' : 'rule versions'}`
})

onMounted(load)

async function load() {
  const current = ++requestId
  loading.value = true
  error.value = ''
  void router.replace({
    query: {
      ...(search.value.trim() ? { q: search.value.trim() } : {}),
      ...(state.value !== 'All' ? { state: state.value } : {}),
      ...(kind.value ? { kind: kind.value } : {}),
    },
  })
  try {
    const result = await dataPlatform.getRuleCatalog({
      query: search.value.trim() || undefined,
      state: state.value === 'All' ? undefined : state.value,
      decisionKind: kind.value || undefined,
    })
    if (current === requestId) catalog.value = result
  } catch (caught) {
    if (current === requestId) {
      error.value = caught instanceof Error ? caught.message : 'The rule catalog could not be loaded.'
    }
  } finally {
    if (current === requestId) loading.value = false
  }
}

function stateTone(value: dataPlatform.DefinitionState) {
  if (value === 'Published') return 'published' as const
  if (value === 'Draft') return 'draft' as const
  return 'neutral' as const
}
</script>

<template>
  <section class="rule-page" aria-labelledby="rule-library-heading">
    <DataPlatformNav />

    <header class="rule-page__header">
      <div class="rule-page__header-copy">
        <p class="eyebrow">Reusable decision logic</p>
        <h1 id="rule-library-heading">Rule Library</h1>
        <p>Find source-agnostic, typed Ledger rules. Applications map these stable contracts into a specific data context.</p>
      </div>
      <div class="rule-page__actions">
        <Btn variant="primary" @click="router.push({ name: 'data-platform.rule.new' })">New rule</Btn>
      </div>
    </header>

    <form class="rule-toolbar" role="search" @submit.prevent="load">
      <div class="rule-field">
        <label for="rule-search">Search rules</label>
        <input id="rule-search" v-model="search" class="rule-input" type="search" placeholder="Name, code, input, or expression" />
      </div>
      <div class="rule-field">
        <label for="rule-state">State</label>
        <ChoiceSelect id="rule-state" v-model="state" :options="stateOptions" :allow-empty="false" />
      </div>
      <div class="rule-field">
        <label for="rule-kind">Rule family</label>
        <ChoiceSelect id="rule-kind" v-model="kind" :options="kindOptions" placeholder="All rule families" />
      </div>
      <Btn class="rule-toolbar__action" type="submit" :loading="loading">Search</Btn>
    </form>

    <p v-if="!loading && !error" class="eyebrow" role="status" aria-live="polite">{{ resultLabel }}</p>

    <div v-if="loading" class="dp-state" role="status" aria-live="polite">
      <span class="dp-state__spinner" aria-hidden="true" />
      <p>Loading governed rule versions…</p>
    </div>
    <div v-else-if="error" class="dp-state dp-state--error" role="alert">
      <p>{{ error }}</p>
      <Btn size="sm" @click="load">Try again</Btn>
    </div>
    <div v-else-if="catalog?.rules.length" class="rule-catalog">
      <RouterLink
        v-for="rule in catalog.rules"
        :key="rule.name"
        :to="{ name: 'data-platform.rule', params: { decision: rule.name } }"
        class="rule-card"
      >
        <div class="rule-card__main">
          <div class="rule-card__top">
            <Chip tone="kind">{{ rule.kind }}</Chip>
            <Chip :tone="stateTone(rule.state)">{{ rule.state }}</Chip>
            <Chip mono>v{{ rule.version }}</Chip>
          </div>
          <h2>{{ rule.label }}</h2>
          <p class="rule-card__code">{{ rule.code }}</p>
          <p class="rule-card__expression">{{ rule.outputs.map((output) => `${output.output_name} = ${output.expression || (rule.outputs.length === 1 ? rule.expression : 'expression missing')}`).join(' · ') || 'No output expressions defined' }}</p>
        </div>
        <div class="rule-card__contract">
          <p>Typed contract</p>
          <div>{{ rule.inputs.map((input) => `${input.input_name}: ${input.data_type}${input.cardinality === 'Many' ? '[]' : input.cardinality ? '' : ' (?)'} · ${input.required ? 'required' : 'optional'} · ${input.nullable == null ? 'nullability unknown' : input.nullable ? 'nullable' : 'non-null'}`).join(' | ') || 'No inputs' }}</div>
          <div>→ {{ rule.outputs.map((output) => `${output.output_name}: ${output.data_type}${output.cardinality === 'Many' ? '[]' : output.cardinality ? '' : ' (?)'} · ${output.nullable == null ? 'nullability unknown' : output.nullable ? 'nullable' : 'non-null'}`).join(' | ') || 'No outputs' }}</div>
          <p>{{ rule.legacy ? `Legacy context · ${rule.grain || 'grain unavailable'}` : `${rule.grain || 'Grain not declared'} · contract revision ${rule.contract_revision || 'unknown'}` }}</p>
        </div>
        <div class="rule-card__evidence">
          <span>{{ rule.test_summary.total ? `${rule.test_summary.passed}/${rule.test_summary.total} tests pass` : 'No test evidence' }}</span>
          <span>{{ rule.used_by_count == null ? 'Usage unavailable' : `${rule.used_by_count} ${rule.used_by_count === 1 ? 'application' : 'applications'}` }}</span>
          <span class="mono">{{ rule.checksum ? rule.checksum.slice(0, 15) : 'No checksum' }}</span>
        </div>
      </RouterLink>
    </div>
    <Empty
      v-else
      title="No rule versions match"
      hint="Adjust the search or filters, or create a source-agnostic rule contract."
    >
      <Btn size="sm" @click="search = ''; state = 'Published'; kind = ''; load()">Clear filters</Btn>
    </Empty>
  </section>
</template>
