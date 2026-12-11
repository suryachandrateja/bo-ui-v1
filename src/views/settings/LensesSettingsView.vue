<script setup lang="ts">
import { computed, nextTick, onMounted, reactive, ref } from 'vue'
import { RouterLink } from 'vue-router'

import Btn from '../../components/ui/Btn.vue'
import Chip from '../../components/ui/Chip.vue'
import ChoiceSelect from '../../components/ui/ChoiceSelect.vue'
import ConfirmDialog from '../../components/ui/ConfirmDialog.vue'
import Empty from '../../components/ui/Empty.vue'
import Panel from '../../components/ui/Panel.vue'
import * as api from '../../lib/api'
import { useAudienceLens } from '../../stores/audienceLens'
import { useSession } from '../../stores/session'

type LensForm = {
  name: string
  label: string
  description: string
  matchMode: api.LensMatchMode
  audiences: string[]
  enabled: boolean
  displayOrder: number
}

const lensStore = useAudienceLens()
const session = useSession()
const canGovern = computed(() => session.can('govern'))
const loading = ref(true)
const saving = ref(false)
const deleting = ref(false)
const error = ref('')
const formError = ref('')
const formErrorElement = ref<HTMLElement | null>(null)
const success = ref('')
const editorOpen = ref(false)
const deleteOpen = ref(false)
const audiences = ref<api.ClassificationValueRow[]>([])
const lenses = ref<api.AudienceLensRow[]>([])
const form = reactive<LensForm>(emptyForm())

const matchModeOptions: Array<{ value: api.LensMatchMode; label: string }> = [
  { value: 'ANY', label: 'ANY selected customer trait' },
  { value: 'ALL', label: 'ALL selected customer traits' },
]

const orderedAudiences = computed(() =>
  [...audiences.value].sort((left, right) => left.label.localeCompare(right.label)),
)

const canSave = computed(
  () => Boolean(canGovern.value && form.label.trim() && form.audiences.length && !saving.value),
)

onMounted(load)

async function load(preferred?: string) {
  loading.value = true
  error.value = ''
  try {
    const [audienceRows, lensRows] = await Promise.all([
      api.listClassificationValues({ scheme: 'AUDIENCE', states: ['Active'], includeUsageCounts: false }),
      api.listAudienceLenses(),
    ])
    audiences.value = audienceRows
    lenses.value = lensRows.sort(
      (left, right) => left.display_order - right.display_order || left.label.localeCompare(right.label),
    )
    if (preferred) editLens(lenses.value.find((lens) => lens.name === preferred))
  } catch (caught) {
    error.value = caught instanceof Error ? caught.message : 'We could not load views.'
  } finally {
    loading.value = false
  }
}

function emptyForm(): LensForm {
  return {
    name: '',
    label: '',
    description: '',
    matchMode: 'ANY',
    audiences: [],
    enabled: true,
    displayOrder: 0,
  }
}

function startNewLens() {
  if (!canGovern.value) return
  Object.assign(form, emptyForm())
  formError.value = ''
  success.value = ''
  editorOpen.value = true
}

function editLens(lens?: api.AudienceLensRow) {
  if (!canGovern.value || !lens) return
  Object.assign(form, {
    name: lens.name,
    label: lens.label,
    description: lens.description ?? '',
    matchMode: lens.match_mode,
    audiences: lens.audiences.map((audience) => audience.name),
    enabled: lens.enabled !== false && lens.enabled !== 0,
    displayOrder: lens.display_order,
  })
  formError.value = ''
  success.value = ''
  editorOpen.value = true
}

function closeEditor() {
  editorOpen.value = false
  formError.value = ''
}

function toggleAudience(name: string) {
  if (form.audiences.includes(name)) {
    form.audiences = form.audiences.filter((audience) => audience !== name)
  } else {
    form.audiences = [...form.audiences, name]
  }
}

async function saveLens() {
  if (!canGovern.value) return
  formError.value = ''
  success.value = ''
  if (!form.label.trim()) {
    formError.value = 'Enter a view name.'
    await focusFormError()
    return
  }
  if (!form.audiences.length) {
    formError.value = 'Choose at least one audience.'
    await focusFormError()
    return
  }

  saving.value = true
  try {
    const saved = await api.saveAudienceLens({
      name: form.name || undefined,
      label: form.label.trim(),
      description: form.description.trim(),
      audiences: form.audiences,
      match_mode: form.matchMode,
      enabled: form.enabled,
      display_order: form.displayOrder,
    })
    await Promise.all([load(saved.name), lensStore.load(session.user, true)])
    success.value = `${saved.label} was saved and is available in the landscape switcher.`
  } catch (caught) {
    formError.value = caught instanceof Error ? caught.message : 'The view could not be saved.'
    await focusFormError()
  } finally {
    saving.value = false
  }
}

async function focusFormError() {
  await nextTick()
  formErrorElement.value?.focus()
}

async function deleteLens() {
  if (!canGovern.value || !form.name) return
  deleting.value = true
  formError.value = ''
  try {
    await api.deleteAudienceLens(form.name)
    const deletedLabel = form.label
    deleteOpen.value = false
    editorOpen.value = false
    Object.assign(form, emptyForm())
    await Promise.all([load(), lensStore.load(session.user, true)])
    success.value = `${deletedLabel} was deleted.`
  } catch (caught) {
    formError.value = caught instanceof Error ? caught.message : 'The view could not be deleted.'
  } finally {
    deleting.value = false
  }
}

function lensAudienceLabels(lens: api.AudienceLensRow) {
  return lens.audiences.map((audience) => audience.label).join(', ')
}

function selectedAudienceLabels() {
  const selected = new Set(form.audiences)
  return orderedAudiences.value.filter((audience) => selected.has(audience.name))
}
</script>

<template>
  <section class="settings-activity lenses" aria-labelledby="lenses-heading">
    <header class="settings-activity__head">
      <div class="settings-activity__heading">
        <RouterLink :to="{ name: 'templates' }" class="settings-back">
          <svg viewBox="0 0 20 20" aria-hidden="true"><path d="m12 5-5 5 5 5" /></svg>
          Design
        </RouterLink>
        <p class="eyebrow">Governance</p>
        <h1 id="lenses-heading">Views</h1>
        <p class="settings-activity__intro">
          Saved views that project one governed banking landscape through selected Audience
          classification values.
        </p>
      </div>
      <div class="settings-activity__actions">
        <span class="settings-activity__count" aria-live="polite">
          {{ loading ? 'Loading' : `${lenses.length} ${lenses.length === 1 ? 'view' : 'views'}` }}
        </span>
        <Btn v-if="canGovern" variant="primary" size="sm" :disabled="loading" @click="startNewLens">
          <svg class="lenses__button-icon" viewBox="0 0 20 20" aria-hidden="true">
            <path d="M10 4v12M4 10h12" />
          </svg>
          New view
        </Btn>
      </div>
    </header>

    <div v-if="!canGovern" class="settings-guidance" role="note">
      <strong>Read-only access.</strong>
      You can review saved views, but you do not have permission to create, edit, or delete them.
    </div>

    <p v-if="success" class="settings-success" role="status">{{ success }}</p>

    <div v-if="error" class="settings-error" role="alert">
      <span>{{ error }}</span>
      <Btn size="sm" @click="load()">Try again</Btn>
    </div>

    <p v-if="loading" class="settings-state" role="status">Loading views…</p>

    <div v-else-if="!error" class="lenses__workspace" :class="{ 'lenses__workspace--editing': editorOpen && canGovern }">
      <Panel title="Saved views" note="Choose a view to review or edit its audience logic." flush>
        <Empty
          v-if="!lenses.length"
          title="No saved views yet"
          hint="The Entire bank view is always available. Add a focused view for a reusable perspective."
        >
          <Btn v-if="canGovern" size="sm" @click="startNewLens">Create the first view</Btn>
        </Empty>

        <ul v-else class="lenses__list">
          <li v-for="lens in lenses" :key="lens.name">
            <button
              type="button"
              class="lenses__row"
              :disabled="!canGovern"
              @click="editLens(lens)"
            >
              <span class="lenses__row-main">
                <span class="lenses__row-title">
                  <strong>{{ lens.label }}</strong>
                  <Chip :tone="lens.enabled ? 'published' : 'neutral'">
                    {{ lens.enabled ? 'Available' : 'Hidden' }}
                  </Chip>
                </span>
                <small>{{ lens.description || 'No description provided.' }}</small>
                <span class="lenses__sources">
                  <b>{{ lens.match_mode }}</b>
                  {{ lensAudienceLabels(lens) }}
                </span>
              </span>
              <svg v-if="canGovern" viewBox="0 0 20 20" aria-hidden="true"><path d="m7 4 6 6-6 6" /></svg>
            </button>
          </li>
        </ul>
      </Panel>

      <Panel
        v-if="editorOpen && canGovern"
        :title="form.name ? 'Edit view' : 'Create view'"
        note="Audience classification values stay independent; this view only defines how they combine for presentation."
      >
        <form class="lenses__form" novalidate @submit.prevent="saveLens">
          <div
            v-if="formError"
            ref="formErrorElement"
            class="lenses__form-error"
            role="alert"
            tabindex="-1"
          >
            {{ formError }}
          </div>

          <label class="lenses__field" for="lens-label">
            <span>Name</span>
            <input
              id="lens-label"
              v-model="form.label"
              type="text"
              maxlength="120"
              autocomplete="off"
              :disabled="saving"
              required
            />
          </label>

          <label class="lenses__field" for="lens-description">
            <span>Description <small>Optional</small></span>
            <textarea
              id="lens-description"
              v-model="form.description"
              rows="3"
              maxlength="500"
              :disabled="saving"
            />
          </label>

          <label class="lenses__field" for="lens-match-mode">
            <span>How audiences combine</span>
            <ChoiceSelect
              id="lens-match-mode"
              v-model="form.matchMode"
              :options="matchModeOptions"
              :allow-empty="false"
              :disabled="saving"
            />
            <small>
              {{
                form.matchMode === 'ALL'
                  ? 'The customer context includes every selected trait. Ledger combines the metadata attached to each trait and labels its source.'
                  : 'The customer context includes at least one selected trait. Ledger combines the metadata attached to the selected traits and labels its source.'
              }}
            </small>
          </label>

          <fieldset class="lenses__audiences" :disabled="saving">
            <legend>Audience values</legend>
            <p>Select at least one active value from the Audience classification dimension.</p>
            <div v-if="orderedAudiences.length" class="lenses__audience-grid">
              <label v-for="audience in orderedAudiences" :key="audience.name">
                <input
                  type="checkbox"
                  :checked="form.audiences.includes(audience.name)"
                  @change="toggleAudience(audience.name)"
                />
                <span>
                  <strong>{{ audience.label }}</strong>
                  <small>{{ audience.description || audience.value_code || 'Audience classification' }}</small>
                </span>
              </label>
            </div>
            <Empty
              v-else
              title="No Audience values are available"
              hint="Create and activate an Audience classification value before composing a view."
            >
              <RouterLink :to="{ name: 'templates.classifications', query: { scheme: 'AUDIENCE' } }" class="settings-row-link">
                Open Business Classifications
              </RouterLink>
            </Empty>
          </fieldset>

          <section v-if="form.audiences.length" class="lenses__preview" aria-labelledby="lens-preview-heading">
            <p class="eyebrow">Preview</p>
            <h3 id="lens-preview-heading">{{ form.label || 'Untitled view' }}</h3>
            <p>
              Customer context:
              <strong>{{ form.matchMode === 'ALL' ? 'all' : 'any' }}</strong>
              selected traits. The landscape brings their applicable metadata together and shows
              which trait explains each result.
            </p>
            <div class="lenses__preview-traits">
              <Chip v-for="audience in selectedAudienceLabels()" :key="audience.name">
                {{ audience.label }}
              </Chip>
            </div>
          </section>

          <label class="lenses__availability">
            <input v-model="form.enabled" type="checkbox" :disabled="saving" />
            <span>
              <strong>Available in Landscape</strong>
              <small>People can select this view from the workspace header.</small>
            </span>
          </label>

          <div class="lenses__actions">
            <Btn
              v-if="form.name"
              type="button"
              variant="danger"
              :disabled="saving"
              @click="deleteOpen = true"
            >
              Delete
            </Btn>
            <span class="lenses__actions-spacer" />
            <Btn type="button" :disabled="saving" @click="closeEditor">Cancel</Btn>
            <Btn type="submit" variant="primary" :loading="saving" :disabled="!canSave">
              {{ form.name ? 'Save changes' : 'Create view' }}
            </Btn>
          </div>
        </form>
      </Panel>

      <Panel
        v-else
        title="How views work"
        note="Today, a view changes presentation and prioritization. Access remains enforced separately, and metadata is never copied."
      >
        <ol class="lenses__explanation">
          <li><span>1</span><p><strong>Select audiences</strong> such as Students and New-to-bank.</p></li>
          <li><span>2</span><p><strong>Choose ALL or ANY</strong> to define the customer context.</p></li>
          <li><span>3</span><p><strong>See provenance</strong> on each result so teams know why it appears.</p></li>
        </ol>
      </Panel>
    </div>

    <ConfirmDialog
      v-if="canGovern"
      v-model:open="deleteOpen"
      title="Delete this view?"
      :description="`${form.label} will disappear from the Landscape switcher. Audience definitions and object applicability are not changed.`"
      confirm-label="Delete view"
      tone="danger"
      :loading="deleting"
      @confirm="deleteLens"
    />
  </section>
</template>

<style src="./settings.css"></style>

<style scoped>
.lenses__workspace {
  display: grid;
  grid-template-columns: minmax(0, 0.95fr) minmax(360px, 1.05fr);
  gap: 16px;
  align-items: start;
}

.lenses__list { margin: 0; padding: 0; list-style: none; }
.lenses__list li + li { border-top: 1px solid var(--rule); }

.lenses__row {
  display: flex;
  width: 100%;
  min-height: 104px;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 15px 18px;
  border: 0;
  background: transparent;
  text-align: left;
}

.lenses__row:hover { background: var(--surface-hover); }
.lenses__row:disabled { cursor: default; color: inherit; }
.lenses__row:disabled:hover { background: transparent; }
.lenses__row-main { display: flex; min-width: 0; flex-direction: column; gap: 5px; }
.lenses__row-title { display: flex; flex-wrap: wrap; align-items: center; gap: 7px; }
.lenses__row-title strong { font-size: 13.5px; }
.lenses__row-main > small { color: var(--ink-soft); font-size: 11.5px; }
.lenses__sources { color: var(--ink-faint); font-size: 10.5px; }
.lenses__sources b { margin-right: 4px; color: var(--accent-strong); font-family: var(--font-mono); font-size: 9px; }
.lenses__row > svg,
.lenses__button-icon { flex: none; width: 16px; fill: none; stroke: currentColor; stroke-linecap: round; stroke-linejoin: round; stroke-width: 1.7; }
.lenses__row > svg { color: var(--ink-faint); }

.lenses__form { display: flex; flex-direction: column; gap: 16px; }
.lenses__form-error { padding: 10px 12px; border: 1px solid var(--block-rule); border-radius: var(--radius); background: var(--block-wash); color: var(--block); font-size: 12px; }
.lenses__field { display: flex; flex-direction: column; gap: 6px; }
.lenses__field > span,
.lenses__audiences legend { color: var(--ink-soft); font-size: 11.5px; font-weight: 600; }
.lenses__field > span small { color: var(--ink-faint); font-weight: 400; }
.lenses__field input,
.lenses__field textarea { width: 100%; min-height: 42px; padding: 9px 11px; border: 1px solid var(--rule-strong); border-radius: var(--radius); background: var(--ground); font-size: 13px; resize: vertical; }
.lenses__field > small { color: var(--ink-faint); font-size: 10.5px; }

.lenses__audiences { min-width: 0; margin: 0; padding: 0; border: 0; }
.lenses__audiences > p { margin-top: 3px; color: var(--ink-faint); font-size: 10.5px; }
.lenses__audience-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 7px; margin-top: 10px; }
.lenses__audience-grid label,
.lenses__availability { display: flex; min-width: 0; align-items: flex-start; gap: 9px; padding: 10px; border: 1px solid var(--rule); border-radius: var(--radius); background: var(--surface); cursor: pointer; }
.lenses__audience-grid label:has(input:checked) { border-color: var(--accent-soft); background: var(--accent-wash); }
.lenses__audience-grid input,
.lenses__availability input { width: 16px; height: 16px; flex: none; margin: 2px 0 0; accent-color: var(--accent); }
.lenses__audience-grid span,
.lenses__availability span { display: flex; min-width: 0; flex-direction: column; }
.lenses__audience-grid strong,
.lenses__availability strong { font-size: 12px; font-weight: 600; }
.lenses__audience-grid small,
.lenses__availability small { color: var(--ink-faint); font-size: 10px; }

.lenses__preview { padding: 14px; border: 1px solid var(--accent-soft); border-radius: var(--radius-lg); background: var(--accent-wash); }
.lenses__preview h3 { margin-top: 3px; font-size: 15px; }
.lenses__preview > p:not(.eyebrow) { margin-top: 4px; color: var(--ink-soft); font-size: 11.5px; }
.lenses__preview-traits { display: flex; flex-wrap: wrap; gap: 5px; margin-top: 10px; }
.lenses__availability { align-items: center; padding: 12px; }
.lenses__actions { display: flex; align-items: center; gap: 8px; padding-top: 4px; }
.lenses__actions-spacer { flex: 1; }

.lenses__explanation { display: grid; gap: 14px; margin: 0; padding: 0; list-style: none; }
.lenses__explanation li { display: flex; align-items: flex-start; gap: 10px; }
.lenses__explanation li > span { display: grid; width: 24px; height: 24px; flex: none; place-items: center; border-radius: 50%; background: var(--accent-wash); color: var(--accent-strong); font-family: var(--font-mono); font-size: 10px; font-weight: 700; }
.lenses__explanation p { color: var(--ink-soft); font-size: 12px; }
.lenses__explanation strong { color: var(--ink); }

@media (max-width: 900px) {
  .lenses__workspace { grid-template-columns: minmax(0, 1fr); }
}

@media (max-width: 520px) {
  .lenses__audience-grid { grid-template-columns: minmax(0, 1fr); }
  .lenses__actions { flex-wrap: wrap; }
  .lenses__actions-spacer { display: none; }
  .lenses__actions :deep(.btn) { flex: 1 1 calc(50% - 8px); }
}

@media (pointer: coarse) {
  .lenses__row { min-height: 112px; }
  .lenses__audience-grid label,
  .lenses__availability { min-height: 44px; }
}
</style>
