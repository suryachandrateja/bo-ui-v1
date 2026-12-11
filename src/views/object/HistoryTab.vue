<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { RouterLink, useRouter } from 'vue-router'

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
const dependencies = ref<api.DependencyView | null>(null)
const dependencyError = ref('')
const adopting = ref('')
const evaluation = ref<api.MetadataEvaluation | null>(null)
const evaluationAvailable = ref(true)
let loadRequest = 0
const canPublish = computed(() =>
  props.identity
    ? session.can('publish', props.identity.object_kind, props.identity.object_type)
    : session.can('publish'),
)
const canAuthor = computed(() =>
  props.identity
    ? session.can('author', props.identity.object_kind, props.identity.object_type)
    : session.can('author'),
)
const relationshipDependencies = computed(
  () => dependencies.value?.items.filter((item) => !api.isContextRelationship(item)) ?? [],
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
  dependencyError.value = ''
  dependencies.value = null
  evaluation.value = null
  evaluationAvailable.value = true
  businessVersion.value = 1
  scheduledFor.value = ''
  try {
    const [nextView, nextDependencies, nextEvaluation] = await Promise.all([
      api.getContent(node),
      api.getDependencies(node).catch((caught) => {
        dependencyError.value = caught instanceof Error ? caught.message : 'Dependency updates are unavailable.'
        return null
      }),
      api.evaluateMetadata(node).catch(() => null),
    ])
    if (request !== loadRequest) return
    view.value = nextView
    dependencies.value = nextDependencies
    evaluation.value = nextEvaluation
    evaluationAvailable.value = Boolean(nextEvaluation)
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

async function adopt(dependency: api.DependencyRow) {
  if (!dependency.available_revision || !canAuthor.value) return
  adopting.value = dependency.name
  error.value = ''
  notice.value = ''
  try {
    await api.adoptDependency(props.node, dependency.name, dependency.available_revision)
    await load()
    notice.value = `${dependency.provider_name} was updated in this object’s draft.`
    emit('changed')
  } catch (caught) {
    error.value = caught instanceof Error ? caught.message : 'The dependency could not be updated.'
  } finally {
    adopting.value = ''
  }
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
    await router.push({ name: 'landscape.change-sets.detail', params: { changeSetId: changeSet.name } })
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

function classificationsFor(entry: api.ContentRevisionRow) {
  if (entry.classifications) return entry.classifications
  const revisions = [view.value?.draft, view.value?.pending, view.value?.published]
  return revisions.find((candidate) => candidate?.revision === entry.name)?.classifications ?? []
}
</script>

<template>
  <div class="history-stack">
    <Panel
      v-if="relationshipDependencies.length || dependencyError"
      title="Dependency updates"
      :note="dependencies?.is_draft ? 'Pins shown for the open draft.' : 'Review newer versions and adopt them into a draft when appropriate.'"
      flush
    >
      <p v-if="dependencyError" class="hist__error" role="alert">{{ dependencyError }}</p>
      <ul v-else class="dependency-list">
        <li v-for="dependency in relationshipDependencies" :key="dependency.name" class="dependency">
          <div class="dependency__identity">
            <RouterLink :to="{ name: 'object.overview', params: { node: dependency.provider_node } }">
              {{ dependency.provider_name }}
            </RouterLink>
            <span>{{ dependency.provider_kind || 'Business object' }}</span>
          </div>
          <div class="dependency__pin">
            <span>Current pin</span>
            <strong>Business v{{ dependency.pinned_business_version }} · Revision {{ dependency.pinned_revision_number }}</strong>
          </div>
          <div v-if="dependency.update_available" class="dependency__available">
            <Chip tone="warn">Update available</Chip>
            <span>Business v{{ dependency.available_business_version }} · Revision {{ dependency.available_revision_number }}</span>
          </div>
          <Chip v-else tone="published">Current</Chip>
          <Btn
            v-if="dependency.update_available"
            size="sm"
            :loading="adopting === dependency.name"
            :disabled="!canAuthor || (Boolean(adopting) && adopting !== dependency.name)"
            @click="adopt(dependency)"
          >
            Adopt in draft
          </Btn>
        </li>
      </ul>
    </Panel>

    <Panel
      v-if="view?.draft || view?.pending"
      title="Release checks"
      note="Findings are evaluated for review and release; they are not a permanent metadata-health score."
    >
      <Empty
        v-if="!evaluationAvailable"
        title="Release checks are unavailable"
        hint="Approval remains protected by server-side validation. Try again before review."
      />
      <Empty
        v-else-if="!evaluation?.findings.length"
        title="No release findings"
        hint="The candidate currently passes platform validation and applicable governance policies."
      />
      <ul v-else class="release-findings">
        <li v-for="finding in evaluation.findings" :key="`${finding.policy}-${finding.path}`">
          <Chip :tone="finding.blocking ? 'block' : 'warn'">
            {{ finding.blocking ? 'Blocks release' : 'Review' }}
          </Chip>
          <span>
            <small>{{ findingSource(finding) }}</small>
            <strong>{{ finding.label }}</strong>
            <p>{{ finding.message }}</p>
            <em>{{ finding.correction }}</em>
          </span>
        </li>
      </ul>
    </Panel>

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
              <div v-if="classificationsFor(entry).length" class="tl__classifications">
                <Chip v-for="item in classificationsFor(entry)" :key="`${item.scheme}-${item.name}`">
                  {{ item.scheme_label || item.scheme }}: {{ item.label }}
                </Chip>
              </div>
              <span>Revision code: <code>{{ entry.name }}</code></span>
              <span>Object Type revision: <code>{{ entry.type_revision }}</code></span>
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

.dependency-list, .release-findings { margin: 0; padding: 0; list-style: none; }
.dependency + .dependency { border-top: 1px solid var(--rule); }
.dependency { display: grid; grid-template-columns: minmax(170px, 1.2fr) minmax(190px, 1fr) minmax(180px, 1fr) auto; gap: 14px; align-items: center; padding: 14px 20px; }
.dependency__identity, .dependency__pin, .dependency__available { display: flex; min-width: 0; flex-direction: column; gap: 3px; }
.dependency__identity a { color: var(--ink); font-size: 13px; font-weight: 600; text-decoration: none; }
.dependency__identity a:hover { color: var(--accent-strong); text-decoration: underline; }
.dependency__identity span, .dependency__pin span, .dependency__available > span { color: var(--ink-faint); font-size: 10.5px; }
.dependency__pin strong { font-size: 11.5px; font-weight: 600; }
.release-findings { display: grid; gap: 8px; }
.release-findings li { display: grid; grid-template-columns: auto minmax(0, 1fr); align-items: start; gap: 10px; padding: 11px 12px; border: 1px solid var(--rule); border-radius: var(--radius); }
.release-findings li > span { display: flex; min-width: 0; flex-direction: column; gap: 3px; }
.release-findings small { color: var(--ink-faint); font-family: var(--font-mono); font-size: 9px; letter-spacing: .06em; text-transform: uppercase; }
.release-findings strong { font-size: 12.5px; }
.release-findings p { color: var(--ink-soft); font-size: 11.5px; }
.release-findings em { color: var(--ink-faint); font-size: 10.5px; font-style: normal; }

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
.tl__classifications { display: flex; flex-wrap: wrap; gap: 5px; margin-top: 7px; }

@media (max-width: 900px) {
  .governance, .governance--pending { grid-template-columns: 1fr 1fr; }
  .governance__summary { grid-column: 1 / -1; }
  .dependency { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}

@media (max-width: 560px) {
  .governance, .governance--pending { grid-template-columns: minmax(0, 1fr); }
  .governance__summary { grid-column: auto; }
  .dependency { grid-template-columns: minmax(0, 1fr); }
}
</style>
