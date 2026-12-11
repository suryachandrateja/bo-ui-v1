<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'

import Btn from '../components/ui/Btn.vue'
import Chip from '../components/ui/Chip.vue'
import ChoiceSelect from '../components/ui/ChoiceSelect.vue'
import Panel from '../components/ui/Panel.vue'
import * as api from '../lib/api'

const props = defineProps<{ runId?: string }>()
const route = useRoute()
const router = useRouter()

const capabilities = ref<api.InvestigationCapability[]>([])
const accounts = ref<api.InvestigationAccount[]>([])
const selectedOffer = ref('')
const selectedAccount = ref('')
const question = ref('Has this account earned this offer reward as of the selected date?')
const asOf = ref('')
const result = ref<api.InvestigationRun | null>(null)
const loading = ref(true)
const loadingAccounts = ref(false)
const running = ref(false)
const error = ref('')
const resultHeading = ref<HTMLElement | null>(null)

const contextOffer = computed(() => String(route.query.offer || ''))
const capability = computed(() =>
  capabilities.value.find((item) => item.offer_node === selectedOffer.value),
)
const offerOptions = computed(() =>
  capabilities.value.map((item) => ({ value: item.offer_node, label: item.offer_name })),
)
const accountOptions = computed(() =>
  accounts.value.map((item) => ({ value: item.account_ref, label: item.label })),
)
const contextUnsupported = computed(
  () => Boolean(contextOffer.value) && !loading.value && !capabilities.value.length,
)
const canRun = computed(
  () => Boolean(selectedOffer.value && selectedAccount.value && asOf.value && question.value.trim()),
)
const resultTone = computed(() => {
  if (result.value?.answer_state === 'EARNED') return 'allow' as const
  if (result.value?.answer_state === 'UNABLE') return 'block' as const
  if (result.value?.answer_state === 'IN_PROGRESS') return 'warn' as const
  return 'neutral' as const
})
const resultLabel = computed(() => (result.value?.answer_state || '').replaceAll('_', ' '))

function money(value?: string | null, currency = 'USD') {
  if (value == null) return 'Not available'
  const amount = Number(value)
  return Number.isFinite(amount)
    ? new Intl.NumberFormat('en-US', { style: 'currency', currency }).format(amount)
    : `${currency} ${value}`
}

function localDate(value?: string | null) {
  if (!value) return 'Not available'
  const date = new Date(value)
  return Number.isNaN(date.valueOf()) ? value : date.toLocaleString()
}

function conditionTone(status: string) {
  if (status === 'MET') return 'allow' as const
  if (status === 'UNKNOWN') return 'warn' as const
  return 'neutral' as const
}

async function loadCapabilities() {
  loading.value = true
  error.value = ''
  try {
    const response = await api.listSupportedInvestigations(contextOffer.value || undefined)
    capabilities.value = response.items
    if (contextOffer.value && response.items.some((item) => item.offer_node === contextOffer.value)) {
      selectedOffer.value = contextOffer.value
    } else if (!selectedOffer.value || !response.items.some((item) => item.offer_node === selectedOffer.value)) {
      selectedOffer.value = response.items[0]?.offer_node || ''
    }
    applyCapabilityDefaults()
    if (selectedOffer.value) await loadAccounts()
  } catch (caught) {
    error.value = caught instanceof Error ? caught.message : 'We could not load supported investigations.'
  } finally {
    loading.value = false
  }
}

function applyCapabilityDefaults() {
  if (!capability.value) return
  question.value = capability.value.suggested_question
  if (!asOf.value) {
    asOf.value = capability.value.configuration.default_as_of || new Date().toISOString().slice(0, 10)
  }
}

async function loadAccounts() {
  if (!selectedOffer.value) {
    accounts.value = []
    selectedAccount.value = ''
    return
  }
  loadingAccounts.value = true
  error.value = ''
  try {
    const response = await api.listInvestigationAccounts(selectedOffer.value)
    accounts.value = response.items
    if (!response.items.some((item) => item.account_ref === selectedAccount.value)) {
      selectedAccount.value = response.items[0]?.account_ref || ''
    }
  } catch (caught) {
    error.value = caught instanceof Error ? caught.message : 'We could not load accounts for this offer.'
  } finally {
    loadingAccounts.value = false
  }
}

async function offerChanged() {
  result.value = null
  selectedAccount.value = ''
  applyCapabilityDefaults()
  await loadAccounts()
}

async function runInvestigation() {
  if (!canRun.value) return
  running.value = true
  error.value = ''
  try {
    result.value = await api.runInvestigation({
      offer_node: selectedOffer.value,
      account_ref: selectedAccount.value,
      as_of: asOf.value,
      question: question.value.trim(),
    })
    await router.replace({
      name: 'investigations.detail',
      params: { runId: result.value.name },
      query: { offer: selectedOffer.value },
    })
    await nextTick()
    resultHeading.value?.focus()
  } catch (caught) {
    error.value = caught instanceof Error ? caught.message : 'The investigation could not be completed.'
  } finally {
    running.value = false
  }
}

async function loadRun(runId: string) {
  loading.value = true
  error.value = ''
  try {
    result.value = await api.getInvestigation(runId)
    selectedOffer.value = result.value.context_node
    asOf.value = result.value.as_of.slice(0, 10)
    question.value = result.value.question
    await loadCapabilities()
    selectedAccount.value = `${result.value.client_code}|${result.value.account_id}`
  } catch (caught) {
    error.value = caught instanceof Error ? caught.message : 'We could not load this investigation.'
    loading.value = false
  }
}

onMounted(async () => {
  if (props.runId) await loadRun(props.runId)
  else await loadCapabilities()
})

watch(
  () => props.runId,
  async (next, previous) => {
    if (next && next !== previous && next !== result.value?.name) await loadRun(next)
    else if (!next && previous) {
      result.value = null
      selectedAccount.value = ''
      asOf.value = ''
      await loadCapabilities()
    }
  },
)
</script>

<template>
  <div class="investigation">
    <nav class="investigation__breadcrumb" aria-label="Breadcrumb">
      <RouterLink :to="{ name: 'investigations.ask' }">Ask</RouterLink>
      <template v-if="result">
        <span aria-hidden="true">/</span>
        <span aria-current="page">Investigation {{ result.name.slice(0, 8) }}</span>
      </template>
    </nav>

    <header class="investigation__hero">
      <div>
        <p class="investigation__eyebrow">Supported investigation</p>
        <h1>Ask Ledger</h1>
        <p>Answer an operational question with a versioned strategy, declared data coverage, and source-row evidence.</p>
      </div>
      <Chip tone="kind">No generative AI</Chip>
    </header>

    <p v-if="error" class="investigation__error" role="alert">
      <span>{{ error }}</span>
      <Btn size="sm" @click="props.runId ? loadRun(props.runId) : loadCapabilities()">Try again</Btn>
    </p>

    <Panel
      v-if="loading && !capabilities.length"
      title="Loading available capability"
      note="Checking configured strategies and private delivery manifests."
    >
      <p class="investigation__status" role="status">Loading investigation setup…</p>
    </Panel>

    <Panel
      v-else-if="contextUnsupported"
      title="This object cannot be investigated yet"
      note="Ledger found no enabled executable strategy for this object."
    >
      <div class="investigation__gap" role="status">
        <strong>Capability gap</strong>
        <p>Add and enable a Bank Strategy Definition for this object before asking operational questions. Ledger will not infer an answer from metadata alone.</p>
        <RouterLink :to="{ name: 'object.overview', params: { node: contextOffer } }">Return to the object</RouterLink>
      </div>
    </Panel>

    <Panel
      v-else-if="!loading && !capabilities.length"
      title="No investigations are configured"
      note="The deployment currently has no enabled executable strategies."
    >
      <p class="investigation__status">Configure a strategy and accepted private data deliveries to make a question available here.</p>
    </Panel>

    <Panel
      v-else
      title="Reward eligibility"
      note="The supported strategy checks posted purchases, linked refunds, the enrollment window, and input coverage."
    >
      <form class="investigation__form" @submit.prevent="runInvestigation">
        <label class="investigation__field" for="investigation-offer">
          <span>Offer</span>
          <ChoiceSelect
            id="investigation-offer"
            v-model="selectedOffer"
            :options="offerOptions"
            :allow-empty="false"
            :disabled="running || Boolean(contextOffer)"
            @update:model-value="offerChanged"
          />
          <small v-if="contextOffer">Set by the object you opened this investigation from.</small>
        </label>

        <label class="investigation__field" for="investigation-account">
          <span>Account</span>
          <ChoiceSelect
            id="investigation-account"
            v-model="selectedAccount"
            :options="accountOptions"
            :allow-empty="false"
            :disabled="loadingAccounts || running || !selectedOffer"
            :placeholder="loadingAccounts ? 'Loading accounts…' : 'Select an account'"
          />
          <small>Demo cases cover earned, in-progress, closed, refund, and missing-data outcomes.</small>
        </label>

        <label class="investigation__field" for="investigation-as-of">
          <span>As-of date</span>
          <input id="investigation-as-of" v-model="asOf" type="date" :disabled="running" required />
          <small>The date is interpreted in {{ capability?.configuration.timezone || 'the strategy timezone' }} through end of day.</small>
        </label>

        <label class="investigation__field investigation__field--wide" for="investigation-question">
          <span>Question</span>
          <textarea id="investigation-question" v-model="question" rows="2" :disabled="running" required />
          <small>This text is saved for audit. Execution uses the explicit capability above; it is not free-form AI interpretation.</small>
        </label>

        <div class="investigation__strategy" aria-label="Active strategy">
          <span>Strategy</span>
          <strong>{{ capability?.label }}</strong>
          <small v-if="capability">
            v{{ capability.strategy_version }} · {{ capability.configuration.currency }}
            {{ capability.configuration.threshold }} in {{ capability.configuration.window_days }} days
          </small>
        </div>

        <div class="investigation__actions">
          <Btn type="submit" variant="primary" :loading="running" :disabled="!canRun">
            Run investigation
          </Btn>
        </div>
      </form>
    </Panel>

    <section v-if="result" class="investigation__result" aria-live="polite">
      <header ref="resultHeading" class="answer" tabindex="-1">
        <div class="answer__lead">
          <Chip :tone="resultTone">{{ resultLabel }}</Chip>
          <p>Direct answer</p>
          <h2>{{ result.answer }}</h2>
          <p>{{ result.offer_name }} · account {{ result.account_id }} · as of {{ localDate(result.as_of) }}</p>
        </div>
        <dl v-if="result.result.summary.currency" class="answer__metrics">
          <div>
            <dt>Qualifying total</dt>
            <dd>{{ money(result.result.summary.qualifying_total, result.result.summary.currency) }}</dd>
          </div>
          <div>
            <dt>Required</dt>
            <dd>{{ money(result.result.summary.threshold, result.result.summary.currency) }}</dd>
          </div>
          <div>
            <dt>Reward</dt>
            <dd>{{ money(result.result.summary.reward_amount, result.result.summary.currency) }}</dd>
          </div>
        </dl>
      </header>

      <Panel v-if="result.limitations.length" title="Why Ledger could not conclude" note="Unknown is distinct from not earned.">
        <ul class="investigation__limitations">
          <li v-for="limitation in result.limitations" :key="limitation.code">
            <strong>{{ limitation.code.replaceAll('_', ' ') }}</strong>
            <span>{{ limitation.message }}</span>
          </li>
        </ul>
      </Panel>

      <Panel title="Conditions" note="Every condition reports met, not met, or unknown.">
        <ul class="condition-list">
          <li v-for="condition in result.result.conditions" :key="condition.label">
            <span>{{ condition.label }}</span>
            <Chip :tone="conditionTone(condition.status)">{{ condition.status.replaceAll('_', ' ') }}</Chip>
          </li>
        </ul>
      </Panel>

      <Panel title="Evidence" note="Each decision links back to the private delivery and source row." flush>
        <div v-if="result.evidence.length" class="evidence-table-wrap">
          <table class="evidence-table">
            <thead>
              <tr><th scope="col">Transaction</th><th scope="col">Posted</th><th scope="col">Type</th><th scope="col">Amount</th><th scope="col">Decision</th><th scope="col">Reason</th><th scope="col">Source</th></tr>
            </thead>
            <tbody>
              <tr v-for="row in result.evidence" :key="row.transaction_id">
                <th scope="row">{{ row.transaction_id }}</th>
                <td>{{ localDate(row.posted_at) }}</td>
                <td>{{ row.transaction_type }}</td>
                <td>{{ money(row.amount, result.result.summary.currency) }}</td>
                <td><Chip :tone="row.decision === 'INCLUDED' ? 'allow' : 'neutral'">{{ row.decision }}</Chip></td>
                <td>{{ row.reason }}</td>
                <td><code>{{ row.source.delivery }}:{{ row.source.row }}</code></td>
              </tr>
            </tbody>
          </table>
        </div>
        <p v-else class="investigation__empty">No transaction rows were used because required input coverage was incomplete.</p>
      </Panel>

      <details class="investigation__provenance">
        <summary>Strategy and input versions</summary>
        <p>Strategy <code>{{ result.strategy }}</code>, version {{ result.strategy_version }}. Run <code>{{ result.name }}</code>.</p>
        <ul>
          <li v-for="input in result.input_versions" :key="`${input.dataset}-${input.delivery}`">
            <strong>{{ input.dataset }}</strong> · {{ input.mode.toLowerCase() }} · <code>{{ input.delivery }}</code> · mapping <code>{{ input.mapping }}</code>
          </li>
        </ul>
      </details>
    </section>
  </div>
</template>

<style scoped>
.investigation { display: flex; flex-direction: column; gap: 20px; max-width: 1180px; margin: 0 auto; }
.investigation__breadcrumb { display: flex; gap: 6px; color: var(--ink-soft); font-size: 12px; }
.investigation__breadcrumb a { color: var(--ink-soft); font-weight: 600; text-decoration: none; }
.investigation__breadcrumb a:hover { color: var(--accent-strong); text-decoration: underline; }
.investigation__hero { display: flex; align-items: flex-start; justify-content: space-between; gap: 24px; padding: 24px; border: 1px solid var(--rule); border-radius: 14px; background: linear-gradient(135deg, var(--surface), var(--accent-wash)); }
.investigation__hero h1 { margin-top: 4px; font-size: 30px; letter-spacing: -0.03em; }
.investigation__hero p:last-child { max-width: 68ch; margin-top: 7px; color: var(--ink-soft); font-size: 13px; }
.investigation__eyebrow { color: var(--accent-strong); font-family: var(--font-mono); font-size: 10px; font-weight: 700; letter-spacing: .1em; text-transform: uppercase; }
.investigation__error { display: flex; align-items: center; justify-content: space-between; gap: 16px; padding: 11px 14px; border: 1px solid var(--block-rule); border-radius: var(--radius); background: var(--block-wash); color: var(--block); font-size: 12.5px; }
.investigation__status, .investigation__empty { color: var(--ink-soft); font-size: 13px; }
.investigation__gap { display: grid; gap: 8px; max-width: 70ch; color: var(--ink-soft); font-size: 13px; }
.investigation__gap strong { color: var(--warn); }
.investigation__gap a { width: fit-content; color: var(--accent-strong); font-weight: 600; }
.investigation__form { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 18px; }
.investigation__field { display: flex; min-width: 0; flex-direction: column; gap: 6px; color: var(--ink); font-size: 12px; font-weight: 600; }
.investigation__field--wide { grid-column: 1 / -1; }
.investigation__field small, .investigation__strategy small { color: var(--ink-faint); font-size: 11.5px; font-weight: 400; line-height: 1.4; }
.investigation__field input, .investigation__field textarea { width: 100%; min-height: 42px; padding: 9px 11px; border: 1px solid var(--rule-strong); border-radius: var(--radius); background: var(--ground); color: var(--ink); font: inherit; font-size: 13px; font-weight: 400; }
.investigation__field textarea { min-height: 68px; resize: vertical; line-height: 1.45; }
.investigation__field input:focus-visible, .investigation__field textarea:focus-visible { border-color: var(--focus); box-shadow: 0 0 0 2px color-mix(in srgb, var(--focus) 14%, transparent); outline: 0; }
.investigation__field input:disabled, .investigation__field textarea:disabled { background: var(--surface-sunk); color: var(--ink-faint); }
.investigation__strategy { display: flex; min-width: 0; flex-direction: column; gap: 3px; justify-content: center; padding: 12px 14px; border: 1px solid var(--rule); border-radius: var(--radius); background: var(--surface-sunk); }
.investigation__strategy > span { color: var(--ink-faint); font-size: 10px; font-weight: 700; letter-spacing: .08em; text-transform: uppercase; }
.investigation__strategy strong { font-size: 12.5px; }
.investigation__actions { display: flex; align-items: center; justify-content: flex-end; grid-column: 3; }
.investigation__result { display: flex; flex-direction: column; gap: 20px; }
.answer { display: grid; grid-template-columns: minmax(0, 1.6fr) minmax(280px, .8fr); gap: 30px; padding: 26px; border: 1px solid var(--accent-soft); border-radius: var(--radius-lg); background: var(--surface); box-shadow: var(--shadow-sm); }
.answer:focus { outline: none; }
.answer__lead > p:first-of-type { margin-top: 12px; color: var(--ink-faint); font-family: var(--font-mono); font-size: 10px; font-weight: 700; letter-spacing: .09em; text-transform: uppercase; }
.answer__lead h2 { max-width: 28ch; margin-top: 5px; font-size: 24px; line-height: 1.25; letter-spacing: -.02em; }
.answer__lead > p:last-child { margin-top: 9px; color: var(--ink-soft); font-size: 12px; }
.answer__metrics { display: grid; grid-template-columns: 1fr; gap: 9px; margin: 0; }
.answer__metrics div { padding: 11px 13px; border: 1px solid var(--rule); border-radius: var(--radius); background: var(--surface-sunk); }
.answer__metrics dt { color: var(--ink-faint); font-size: 9.5px; font-weight: 700; letter-spacing: .08em; text-transform: uppercase; }
.answer__metrics dd { margin: 3px 0 0; font-size: 17px; font-variant-numeric: tabular-nums; }
.investigation__limitations, .condition-list { display: flex; flex-direction: column; gap: 0; margin: 0; padding: 0; list-style: none; }
.investigation__limitations li { display: grid; gap: 4px; padding: 11px 0; border-top: 1px solid var(--rule); }
.investigation__limitations li:first-child, .condition-list li:first-child { border-top: 0; }
.investigation__limitations strong { color: var(--block); font-size: 11px; }
.investigation__limitations span { color: var(--ink-soft); font-size: 13px; }
.condition-list li { display: flex; align-items: center; justify-content: space-between; gap: 16px; min-height: 42px; border-top: 1px solid var(--rule); font-size: 13px; }
.evidence-table-wrap { max-width: 100%; overflow-x: auto; }
.evidence-table { width: 100%; border-collapse: collapse; font-size: 12px; }
.evidence-table th, .evidence-table td { padding: 11px 13px; border-bottom: 1px solid var(--rule); text-align: left; vertical-align: top; }
.evidence-table thead th { color: var(--ink-faint); font-size: 9.5px; letter-spacing: .07em; text-transform: uppercase; white-space: nowrap; }
.evidence-table tbody th { color: var(--ink); font-family: var(--font-mono); font-weight: 600; }
.evidence-table td { color: var(--ink-soft); }
.evidence-table code, .investigation__provenance code { overflow-wrap: anywhere; color: var(--ink-faint); font-size: 10.5px; }
.investigation__empty { padding: 20px; }
.investigation__provenance { padding: 13px 16px; border: 1px solid var(--rule); border-radius: var(--radius); background: var(--surface-sunk); color: var(--ink-soft); font-size: 12px; }
.investigation__provenance summary { cursor: pointer; color: var(--ink); font-weight: 600; }
.investigation__provenance p { margin-top: 12px; }
.investigation__provenance ul { display: grid; gap: 6px; margin: 10px 0 0; padding-left: 18px; }

@media (max-width: 820px) {
  .investigation__form { grid-template-columns: 1fr 1fr; }
  .investigation__field--wide { grid-column: 1 / -1; }
  .investigation__actions { grid-column: 2; }
  .answer { grid-template-columns: 1fr; }
  .answer__metrics { grid-template-columns: repeat(3, minmax(0, 1fr)); }
}

@media (max-width: 560px) {
  .investigation__hero { flex-direction: column; padding: 20px; }
  .investigation__hero h1 { font-size: 26px; }
  .investigation__form { grid-template-columns: 1fr; }
  .investigation__field--wide, .investigation__actions { grid-column: 1; }
  .investigation__actions .btn { width: 100%; }
  .answer { padding: 20px; }
  .answer__metrics { grid-template-columns: 1fr; }
  .condition-list li { align-items: flex-start; flex-direction: column; padding: 10px 0; }
}

@media (pointer: coarse) {
  .investigation__field input { min-height: 44px; }
}
</style>
