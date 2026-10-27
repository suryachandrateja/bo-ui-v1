<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'

import Btn from '../../components/ui/Btn.vue'
import Chip from '../../components/ui/Chip.vue'
import Empty from '../../components/ui/Empty.vue'
import ImpactPreview from '../../components/ui/ImpactPreview.vue'
import Panel from '../../components/ui/Panel.vue'
import * as api from '../../lib/api'
import { useSession } from '../../stores/session'

const props = defineProps<{ node: string; identity?: api.NodeRow }>()
const emit = defineEmits<{ changed: [] }>()
const router = useRouter()
const session = useSession()

const loading = ref(true)
const working = ref(false)
const error = ref('')
const notice = ref('')
const view = ref<api.ContentView | null>(null)
const businessVersion = ref(1)
const scheduledFor = ref('')
const impact = ref<api.ImpactReport | null>(null)
const impactLoading = ref(false)
const impactError = ref('')
let loadRequest = 0
const canPublish = computed(() =>
  props.identity
    ? session.can('publish', props.identity.object_kind, props.identity.object_type)
    : session.can('publish'),
)

const targetRevision = computed(() => view.value?.pending?.revision ?? view.value?.published?.revision ?? '')
const canCoordinate = computed(() => Boolean(targetRevision.value))

async function load() {
  const request = ++loadRequest
  const node = props.node
  loading.value = true
  error.value = ''
  notice.value = ''
  view.value = null
  impact.value = null
  impactLoading.value = false
  impactError.value = ''
  businessVersion.value = 1
  scheduledFor.value = ''
  try {
    const nextView = await api.getContent(node)
    if (request !== loadRequest) return
    view.value = nextView
    businessVersion.value = nextView.draft?.business_version ?? nextView.published?.business_version ?? 1
    if (nextView.draft) {
      impactLoading.value = true
      try {
        const nextImpact = await api.previewImpact('publish_content', node)
        if (request !== loadRequest) return
        impact.value = nextImpact
      } catch (caught) {
        if (request !== loadRequest) return
        impactError.value = caught instanceof Error
          ? caught.message
          : 'Impact could not be checked. Approval remains unavailable.'
      } finally {
        if (request === loadRequest) impactLoading.value = false
      }
    }
  } catch (caught) {
    if (request !== loadRequest) return
    error.value = caught instanceof Error ? caught.message : 'We could not load this item’s activity.'
  } finally {
    if (request === loadRequest) loading.value = false
  }
}

onMounted(load)
watch(() => props.node, load)

function scheduleValue() {
  return scheduledFor.value ? scheduledFor.value.replace('T', ' ') : undefined
}

async function run(action: () => Promise<unknown>, success: string) {
  if (!canPublish.value) return
  working.value = true
  error.value = ''
  notice.value = ''
  try {
    await action()
    await load()
    notice.value = success
    emit('changed')
  } catch (caught) {
    error.value = caught instanceof Error ? caught.message : 'The revision could not be updated.'
  } finally {
    working.value = false
  }
}

function approve() {
  const node = props.node
  const version = businessVersion.value
  const scheduled = scheduleValue()
  return run(
    () => api.approveContent(node, {
      business_version: version,
      scheduled_for: scheduled,
    }),
    scheduled ? 'Revision approved and scheduled.' : 'Revision approved and ready to activate.',
  )
}

function activate() {
  const revision = view.value?.pending?.revision
  const node = props.node
  if (!revision) return
  return run(
    () => api.activateContent(node, revision),
    'The approved revision is now active.',
  )
}

function withdraw() {
  const revision = view.value?.pending?.revision
  if (!revision) return
  return run(
    () => api.withdrawContent(revision),
    'The pending revision was withdrawn.',
  )
}

async function coordinate() {
  if (!canPublish.value) return
  const node = props.node
  const revision = targetRevision.value
  if (!revision) return
  working.value = true
  error.value = ''
  try {
    const changeSet = await api.createChangeSet({
      root_node: node,
      target_revision: revision,
    })
    await router.push({ name: 'library.change-sets.detail', params: { changeSetId: changeSet.name } })
  } catch (caught) {
    error.value = caught instanceof Error ? caught.message : 'The change set could not be created.'
    working.value = false
  }
}

function tone(state: api.ContentRevisionRow['governance_state']) {
  if (state === 'Active') return 'published' as const
  if (state === 'Approved') return 'allow' as const
  if (state === 'Scheduled') return 'warn' as const
  if (state === 'Withdrawn') return 'block' as const
  return state === 'Draft' ? ('draft' as const) : ('neutral' as const)
}
</script>

<template>
  <div class="history-stack">
    <Panel
      v-if="view?.draft || view?.pending || canCoordinate"
      title="Revision governance"
      note="Approve a fixed revision, activate it when ready, or coordinate dependent updates in a change set."
    >
      <p v-if="error" class="hist__error" role="alert">{{ error }}</p>
      <p v-if="notice" class="hist__notice" role="status">{{ notice }}</p>
      <p v-if="impactError" class="hist__error" role="alert">{{ impactError }}</p>
      <p v-if="!canPublish" class="hist__readonly">
        You can review this change history, but you do not have release permission for this object.
      </p>

      <ImpactPreview v-if="view?.draft" :report="impact" :loading="impactLoading" />

      <form v-if="view?.draft" class="governance" @submit.prevent="approve">
        <div class="governance__summary">
          <strong>Draft revision {{ view.draft.revision_number }}</strong>
          <span>Based on {{ view.draft.activation_base_revision || 'a new item' }}</span>
        </div>
        <label>
          <span>Business version</span>
          <input v-model.number="businessVersion" type="number" min="1" step="1" :disabled="!canPublish" required />
        </label>
        <label>
          <span>Schedule activation <small>Optional</small></span>
          <input v-model="scheduledFor" type="datetime-local" :disabled="!canPublish" />
        </label>
        <Btn
          variant="primary"
          type="submit"
          :loading="working"
          :disabled="!canPublish || impactLoading || !impact || impact.decision === 'block'"
        >
          Approve revision
        </Btn>
      </form>

      <div v-else-if="view?.pending" class="governance governance--pending">
        <div class="governance__summary">
          <strong>Business version {{ view.pending.business_version }} is {{ view.pending.governance_state.toLowerCase() }}</strong>
          <span v-if="view.pending.scheduled_for">Activation is scheduled for {{ view.pending.scheduled_for }}.</span>
          <span v-else>It is frozen and ready for activation.</span>
        </div>
        <Btn
          v-if="view.pending.governance_state === 'Approved'"
          variant="primary"
          :loading="working"
          :disabled="!canPublish"
          @click="activate"
        >
          Activate
        </Btn>
        <Btn :disabled="!canPublish || working" @click="coordinate">Coordinate dependents</Btn>
        <Btn variant="ghost" :disabled="!canPublish || working" @click="withdraw">Withdraw</Btn>
      </div>

      <div v-else-if="canCoordinate" class="governance governance--pending">
        <div class="governance__summary">
          <strong>Business version {{ view?.published?.business_version }} is active</strong>
          <span>Dependent objects stay pinned until their owners adopt this revision.</span>
        </div>
        <Btn :loading="working" :disabled="!canPublish" @click="coordinate">Coordinate dependents</Btn>
      </div>
    </Panel>

    <Panel title="Activity and versions" flush>
      <p v-if="error && !view" class="hist__error" role="alert">{{ error }}</p>
      <p v-else-if="loading" class="hist__loading" role="status">Loading activity…</p>
      <Empty
        v-else-if="!view?.history.length"
        title="No activity yet"
        hint="Saved changes will appear here."
      />
      <ol v-else class="timeline">
        <li v-for="entry in view?.history ?? []" :key="entry.name" class="tl">
          <span class="tl__dot" :class="`tl__dot--${entry.governance_state.toLowerCase()}`" aria-hidden="true" />
          <div class="tl__body">
            <div class="tl__head">
              <span class="tl__num tnum">Business version {{ entry.business_version }}</span>
              <span class="tl__revision tnum">Revision {{ entry.revision_number }}</span>
              <Chip :tone="tone(entry.governance_state)">{{ entry.governance_state }}</Chip>
              <span v-if="entry.activated_at || entry.published_at" class="tl__when tnum">
                {{ entry.activated_at || entry.published_at }}
              </span>
              <span v-if="entry.activated_by || entry.published_by" class="tl__who">
                {{ entry.activated_by || entry.published_by }}
              </span>
            </div>
            <details class="tl__system">
              <summary>Revision details</summary>
              <span>Revision code: <code>{{ entry.name }}</code></span>
              <span>Template: <code>{{ entry.type_revision }}</code></span>
              <span v-if="entry.activation_base_revision">Activation base: <code>{{ entry.activation_base_revision }}</code></span>
              <span v-if="entry.change_set">Change set: <code>{{ entry.change_set }}</code></span>
              <span v-if="entry.content_checksum">Content checksum: <code>{{ entry.content_checksum }}</code></span>
              <span v-if="entry.dependency_checksum">Dependency checksum: <code>{{ entry.dependency_checksum }}</code></span>
            </details>
          </div>
        </li>
      </ol>
    </Panel>
  </div>
</template>

<style scoped>
.history-stack { display: flex; flex-direction: column; gap: 16px; }

.hist__error,
.hist__notice,
.hist__loading,
.hist__readonly {
  margin: 16px 20px;
  padding: 10px 13px;
  border-radius: var(--radius);
  font-size: 12.5px;
}

.hist__error { background: var(--block-wash); border: 1px solid var(--block-rule); color: var(--block); }
.hist__notice { background: var(--allow-wash); border: 1px solid var(--allow-rule); color: var(--allow); }
.hist__loading { color: var(--ink-soft); }
.hist__readonly { border: 1px solid var(--rule); background: var(--surface-sunk); color: var(--ink-soft); }

.governance {
  display: grid;
  grid-template-columns: minmax(220px, 1fr) minmax(130px, 170px) minmax(190px, 230px) auto;
  gap: 12px;
  align-items: end;
}

.governance--pending { grid-template-columns: minmax(260px, 1fr) auto auto auto; align-items: center; }
.governance__summary { display: flex; flex-direction: column; gap: 4px; min-width: 0; }
.governance__summary strong { font-size: 13px; }
.governance__summary span { color: var(--ink-soft); font-size: 11.5px; }
.governance label { display: flex; flex-direction: column; gap: 6px; color: var(--ink); font-size: 11.5px; font-weight: 600; }
.governance label small { color: var(--ink-faint); font-weight: 400; }
.governance input {
  min-width: 0;
  min-height: 38px;
  padding: 7px 10px;
  border: 1px solid var(--rule-strong);
  border-radius: var(--radius);
  background: var(--ground);
  color: var(--ink);
}
.governance input:focus { border-color: var(--focus); outline: 2px solid color-mix(in srgb, var(--focus) 18%, transparent); }

.timeline { margin: 0; padding: 8px 20px 16px; list-style: none; }
.tl { position: relative; display: flex; gap: 14px; padding: 12px 0; }
.tl:not(:last-child)::before { content: ''; position: absolute; left: 4px; top: 26px; bottom: -4px; width: 1px; background: var(--rule); }
.tl__dot { flex: none; width: 9px; height: 9px; margin-top: 6px; border-radius: 50%; border: 2px solid var(--surface); background: var(--state-draft); box-shadow: 0 0 0 1px var(--rule-strong); }
.tl__dot--active { background: var(--state-published); }
.tl__dot--approved { background: var(--allow); }
.tl__dot--scheduled { background: var(--warn); }
.tl__dot--withdrawn { background: var(--block); }
.tl__body { min-width: 0; }
.tl__head { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
.tl__num { font-size: 12.5px; font-weight: 700; }
.tl__revision, .tl__when, .tl__who { color: var(--ink-faint); font-size: 11.5px; }
.tl__system { color: var(--ink-faint); font-size: 10.5px; }
.tl__system summary { width: fit-content; margin-top: 7px; cursor: pointer; font-weight: 600; }
.tl__system span { display: flex; gap: 6px; margin-top: 5px; overflow-wrap: anywhere; }

@media (max-width: 900px) {
  .governance, .governance--pending { grid-template-columns: 1fr 1fr; }
  .governance__summary { grid-column: 1 / -1; }
}

@media (max-width: 560px) {
  .governance, .governance--pending { grid-template-columns: minmax(0, 1fr); }
  .governance__summary { grid-column: auto; }
}
</style>
