<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { RouterLink } from 'vue-router'

import LandscapeNav from '../../components/landscape/LandscapeNav.vue'
import Btn from '../../components/ui/Btn.vue'
import Chip from '../../components/ui/Chip.vue'
import Panel from '../../components/ui/Panel.vue'
import * as api from '../../lib/api'

const props = defineProps<{ changeSetId: string }>()
const changeSet = ref<api.ChangeSet | null>(null)
const loading = ref(true)
const working = ref('')
const error = ref('')
const notice = ref('')
const scheduledFor = ref('')
const metadataEvaluations = ref<Record<string, api.MetadataEvaluation>>({})
const metadataLoading = ref(false)
const metadataError = ref('')

const includedCount = computed(() => changeSet.value?.items.filter((item) => item.included).length ?? 0)
const includedItems = computed(() => changeSet.value?.items.filter((item) => item.included) ?? [])
const metadataFindings = computed(() =>
  includedItems.value.flatMap((item) =>
    (metadataEvaluations.value[item.name]?.findings ?? []).map((finding) => ({
      ...finding,
      node: item.node,
      nodeName: item.node_name,
    })),
  ),
)
const blockingMetadataCount = computed(
  () => metadataFindings.value.filter((finding) => finding.blocking).length,
)
const warningMetadataCount = computed(
  () => metadataFindings.value.filter((finding) => !finding.blocking).length,
)
const metadataChecksReady = computed(
  () => !metadataLoading.value && !metadataError.value && !blockingMetadataCount.value,
)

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
    changeSet.value = await api.getChangeSet(props.changeSetId)
    if (changeSet.value.scheduled_for) {
      scheduledFor.value = String(changeSet.value.scheduled_for).replace(' ', 'T').slice(0, 16)
    }
    await loadMetadataEvaluations()
  } catch (caught) {
    error.value = caught instanceof Error ? caught.message : 'We could not load this change set.'
  } finally {
    loading.value = false
  }
}

onMounted(load)
watch(() => props.changeSetId, load)

async function run(name: string, action: () => Promise<api.ChangeSet>, success: string) {
  working.value = name
  error.value = ''
  notice.value = ''
  try {
    changeSet.value = await action()
    await loadMetadataEvaluations()
    notice.value = success
  } catch (caught) {
    error.value = caught instanceof Error ? caught.message : 'The change set could not be updated.'
  } finally {
    working.value = ''
  }
}

async function loadMetadataEvaluations() {
  const current = changeSet.value
  metadataEvaluations.value = {}
  metadataError.value = ''
  if (!current || !['Prepared', 'Approved', 'Scheduled'].includes(current.state)) return

  metadataLoading.value = true
  try {
    const rows = await Promise.all(
      current.items
        .filter((item) => item.included)
        .map(async (item) => ({
          item: item.name,
          evaluation: await api.evaluateMetadata(
            item.node,
            item.draft_revision || item.to_revision,
          ),
        })),
    )
    metadataEvaluations.value = Object.fromEntries(
      rows.map((row) => [row.item, row.evaluation]),
    )
  } catch (caught) {
    metadataError.value =
      caught instanceof Error ? caught.message : 'Metadata release checks could not be completed.'
  } finally {
    metadataLoading.value = false
  }
}

function toggle(item: api.ChangeSetItem) {
  if (!changeSet.value || item.item_type === 'Root') return
  return run(
    item.name,
    () => api.setChangeSetItem(changeSet.value!.name, item.name, !item.included),
    'Included items updated.',
  )
}

function prepare() {
  return run('prepare', () => api.prepareChangeSet(props.changeSetId), 'Dependent drafts were prepared and pinned.')
}

function approve() {
  const schedule = scheduledFor.value ? scheduledFor.value.replace('T', ' ') : undefined
  return run(
    'approve',
    () => api.approveChangeSet(props.changeSetId, schedule),
    schedule ? 'The change set was approved and scheduled.' : 'The change set was approved.',
  )
}

function activate() {
  return run('activate', () => api.activateChangeSet(props.changeSetId), 'All included revisions are now active.')
}

function findingSource(finding: api.MetadataEvaluation['findings'][number]) {
  if (finding.source_type === 'PLATFORM_VALIDATION' || finding.category === 'PLATFORM_INVARIANT') {
    return 'Platform validation'
  }
  if (finding.source_type === 'ADVISORY_CHECK' || finding.category === 'ADVISORY_CHECK') {
    return 'Advisory check'
  }
  return 'Governance policy'
}
</script>

<template>
  <section class="change-set" aria-labelledby="change-set-heading">
    <LandscapeNav />
    <header class="change-set__head">
      <div>
        <RouterLink :to="{ name: 'landscape.change-sets' }" class="library-back">
          <svg viewBox="0 0 20 20" aria-hidden="true"><path d="m12.5 4-6 6 6 6" /></svg>
          Change sets
        </RouterLink>
        <h1 id="change-set-heading">{{ changeSet?.title || 'Change set' }}</h1>
        <p v-if="changeSet?.reason">{{ changeSet.reason }}</p>
      </div>
      <Chip v-if="changeSet" :tone="tone(changeSet.state)">{{ changeSet.state }}</Chip>
    </header>

    <p v-if="loading" class="change-set__state" role="status">Loading change set…</p>
    <p v-if="error" class="change-set__error" role="alert">{{ error }}</p>
    <p v-if="notice" class="change-set__notice" role="status">{{ notice }}</p>

    <template v-if="changeSet">
      <Panel title="Governance" :note="`${includedCount} revision${includedCount === 1 ? '' : 's'} will move together.`">
        <div class="change-set__actions">
          <template v-if="changeSet.state === 'Draft'">
            <p>Select the dependent objects that should adopt this exact root revision, then prepare their drafts.</p>
            <Btn variant="primary" :loading="working === 'prepare'" :disabled="Boolean(working)" @click="prepare">Prepare revisions</Btn>
          </template>
          <template v-else-if="changeSet.state === 'Prepared'">
            <label for="change-set-schedule">
              <span>Schedule activation <small>Optional</small></span>
              <input id="change-set-schedule" v-model="scheduledFor" type="datetime-local" />
            </label>
            <Btn
              variant="primary"
              :loading="working === 'approve'"
              :disabled="Boolean(working) || !metadataChecksReady"
              @click="approve"
            >
              Approve change set
            </Btn>
          </template>
          <template v-else-if="changeSet.state === 'Approved'">
            <p>Every revision is frozen. Activation will recheck the reviewed bases and pins.</p>
            <Btn
              variant="primary"
              :loading="working === 'activate'"
              :disabled="Boolean(working) || !metadataChecksReady"
              @click="activate"
            >
              Activate together
            </Btn>
          </template>
          <p v-else-if="changeSet.state === 'Scheduled'">
            Scheduled for {{ changeSet.scheduled_for }}. The scheduler will recheck every reviewed base and pin before activation.
          </p>
          <p v-else-if="changeSet.state === 'Active'">All included revisions were activated together.</p>
        </div>
      </Panel>

      <Panel
        v-if="['Prepared', 'Approved', 'Scheduled'].includes(changeSet.state)"
        title="Release checks"
        note="Platform validations and bank governance policies are evaluated against every included revision."
      >
        <p v-if="metadataLoading" class="change-set__metadata-state" role="status">
          Evaluating included revisions…
        </p>
        <div v-else-if="metadataError" class="change-set__metadata-error" role="alert">
          <span>{{ metadataError }}</span>
          <Btn size="sm" @click="loadMetadataEvaluations">Try again</Btn>
        </div>
        <template v-else>
          <div class="change-set__metadata-summary">
            <Chip :tone="blockingMetadataCount ? 'block' : 'published'">
              {{ blockingMetadataCount ? `${blockingMetadataCount} blocking` : 'Release checks passed' }}
            </Chip>
            <Chip v-if="warningMetadataCount" tone="warn">
              {{ warningMetadataCount }} {{ warningMetadataCount === 1 ? 'warning' : 'warnings' }}
            </Chip>
          </div>
          <ul v-if="metadataFindings.length" class="change-set__metadata-findings">
            <li
              v-for="finding in metadataFindings"
              :key="`${finding.node}-${finding.policy}-${finding.path}`"
            >
              <Chip :tone="finding.blocking ? 'block' : 'warn'">
                {{ finding.blocking ? 'Blocks release' : 'Warning' }}
              </Chip>
              <span>
                <small class="change-set__finding-source">{{ findingSource(finding) }}</small>
                <strong>{{ finding.nodeName }} · {{ finding.label }}</strong>
                <small class="mono">{{ finding.path }}</small>
                <p>{{ finding.message }}</p>
              </span>
            </li>
          </ul>
          <p v-else class="change-set__metadata-state">
            Every included revision passes platform validation and applicable governance policies.
          </p>
        </template>
      </Panel>

      <Panel title="Included revisions" flush>
        <table class="library-table change-set__table">
          <caption>Root and dependent revisions in this change set</caption>
          <thead><tr><th scope="col">Include</th><th scope="col">Business object</th><th scope="col">Role</th><th scope="col">From</th><th scope="col">To</th><th scope="col">Item state</th></tr></thead>
          <tbody>
            <tr v-for="item in changeSet.items" :key="item.name">
              <td data-label="Include">
                <input
                  type="checkbox"
                  :checked="item.included"
                  :disabled="changeSet.state !== 'Draft' || item.item_type === 'Root' || Boolean(working)"
                  :aria-label="`Include ${item.node_name}`"
                  @change="toggle(item)"
                />
              </td>
              <td data-label="Business object">
                <RouterLink :to="{ name: 'object.content', params: { node: item.node } }" class="library-table__primary">{{ item.node_name }}</RouterLink>
              </td>
              <td data-label="Role">{{ item.item_type }}</td>
              <td data-label="From"><code>{{ item.from_revision || item.base_revision || 'New' }}</code></td>
              <td data-label="To"><code>{{ item.to_revision }}</code></td>
              <td data-label="Item state">
                <Chip :tone="item.item_state === 'Conflict' ? 'block' : item.item_state === 'Activated' ? 'published' : 'neutral'">{{ item.item_state }}</Chip>
                <span v-if="item.conflict_message" class="library-table__secondary">{{ item.conflict_message }}</span>
              </td>
            </tr>
          </tbody>
        </table>
      </Panel>
    </template>
  </section>
</template>

<style src="./library.css"></style>
<style scoped>
.change-set { display: flex; flex-direction: column; gap: 16px; min-width: 0; }
.change-set__head { display: flex; align-items: flex-start; justify-content: space-between; gap: 20px; }
.change-set__head > div { min-width: 0; }
.change-set__head h1 { margin-top: 5px; font-size: 26px; letter-spacing: -0.02em; }
.change-set__head p { margin-top: 5px; color: var(--ink-soft); font-size: 12.5px; }
.change-set__state, .change-set__error, .change-set__notice { padding: 11px 14px; border-radius: var(--radius); font-size: 12.5px; }
.change-set__state { color: var(--ink-soft); }
.change-set__error { border: 1px solid var(--block-rule); background: var(--block-wash); color: var(--block); }
.change-set__notice { border: 1px solid var(--allow-rule); background: var(--allow-wash); color: var(--allow); }
.change-set__actions { display: flex; align-items: end; justify-content: flex-end; gap: 14px; }
.change-set__actions p { flex: 1; color: var(--ink-soft); font-size: 12.5px; }
.change-set__actions label { display: flex; flex: 1; flex-direction: column; gap: 6px; max-width: 260px; font-size: 11.5px; font-weight: 600; }
.change-set__actions label small { color: var(--ink-faint); font-weight: 400; }
.change-set__actions input { min-height: 38px; padding: 7px 10px; border: 1px solid var(--rule-strong); border-radius: var(--radius); background: var(--ground); color: var(--ink); }
.change-set__table code { overflow-wrap: anywhere; color: var(--ink-soft); font-size: 10.5px; }
.change-set__table input[type='checkbox'] { width: 17px; height: 17px; accent-color: var(--accent); }
.change-set__metadata-state { color: var(--ink-soft); font-size: 12.5px; }
.change-set__metadata-error { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 10px 12px; border: 1px solid var(--block-rule); border-radius: var(--radius); background: var(--block-wash); color: var(--block); font-size: 12px; }
.change-set__metadata-summary { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 12px; }
.change-set__metadata-findings { display: grid; gap: 10px; margin: 0; padding: 0; list-style: none; }
.change-set__metadata-findings li { display: grid; grid-template-columns: auto minmax(0, 1fr); align-items: start; gap: 10px; padding-top: 10px; border-top: 1px solid var(--rule); }
.change-set__metadata-findings span { display: flex; min-width: 0; flex-direction: column; gap: 3px; }
.change-set__metadata-findings strong { font-size: 12.5px; }
.change-set__metadata-findings small { color: var(--ink-faint); font-size: 10px; overflow-wrap: anywhere; }
.change-set__metadata-findings p { color: var(--ink-soft); font-size: 11.5px; }
@media (max-width: 620px) {
  .change-set__head, .change-set__actions { align-items: stretch; flex-direction: column; }
  .change-set__actions label { max-width: none; }
  .change-set__metadata-error { align-items: flex-start; flex-direction: column; }
}
</style>
