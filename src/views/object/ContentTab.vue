<script setup lang="ts">
/**
 * Draft-first authoring, and publication through an impact decision.
 *
 * The form writes a Draft. It never writes the object's typed columns -- those
 * are a published projection, and the server refuses direct edits. Publishing
 * is a decision screen, not a toast, because impact analysis is governance
 * rather than analytics.
 */
import { computed, onMounted, ref, watch } from 'vue'

import Btn from '../../components/ui/Btn.vue'
import Chip from '../../components/ui/Chip.vue'
import ImpactPreview from '../../components/ui/ImpactPreview.vue'
import Panel from '../../components/ui/Panel.vue'
import * as api from '../../lib/api'

const props = defineProps<{ node: string }>()
const emit = defineEmits<{ changed: [] }>()

const loading = ref(true)
const error = ref('')
const notice = ref('')
const saving = ref(false)
const publishing = ref(false)
const view = ref<api.ContentView | null>(null)
const values = ref<Record<string, string>>({})
const impact = ref<api.ImpactReport | null>(null)
const impactLoading = ref(false)
const confirming = ref(false)

const editable = computed(() => (view.value?.contract ?? []).filter((f) => f.enabled && !f.repeatable))

const NUMERIC = new Set(['Currency', 'Float', 'Int', 'Percent'])

/** Whether a contract data type should render as a numeric input. */
function numeric(dataType: string) {
  return NUMERIC.has(dataType)
}
const published = computed(() => view.value?.published?.content ?? {})

async function load() {
  loading.value = true
  error.value = ''
  try {
    const next = await api.getContent(props.node)
    view.value = next
    const source = next.draft?.content ?? next.published?.content ?? {}
    values.value = Object.fromEntries(
      (next.contract ?? [])
        .filter((field) => !field.repeatable)
        .map((field) => [field.field_key, String(source[field.field_key] ?? '')]),
    )
  } catch (caught) {
    error.value = caught instanceof Error ? caught.message : 'Could not load content.'
  } finally {
    loading.value = false
  }
}

onMounted(load)
watch(() => props.node, load)

const dirty = computed(() => {
  const source = view.value?.draft?.content ?? view.value?.published?.content ?? {}
  return editable.value.some((field) => String(source[field.field_key] ?? '') !== values.value[field.field_key])
})

async function saveDraft() {
  saving.value = true
  error.value = ''
  notice.value = ''
  try {
    const payload = Object.fromEntries(
      editable.value.map((field) => [field.field_key, values.value[field.field_key] ?? '']),
    )
    await api.saveContentDraft(props.node, payload)
    notice.value = 'Draft saved. Published content is unchanged.'
    await load()
    emit('changed')
  } catch (caught) {
    error.value = caught instanceof Error ? caught.message : 'Could not save the draft.'
  } finally {
    saving.value = false
  }
}

async function openPublish() {
  confirming.value = true
  impactLoading.value = true
  impact.value = null
  try {
    impact.value = await api.previewImpact('publish_content', props.node)
  } catch (caught) {
    error.value = caught instanceof Error ? caught.message : 'Could not compute impact.'
  } finally {
    impactLoading.value = false
  }
}

async function confirmPublish() {
  publishing.value = true
  error.value = ''
  try {
    await api.publishContent(props.node)
    notice.value = 'Published. Previous content remains as history.'
    confirming.value = false
    await load()
    emit('changed')
  } catch (caught) {
    error.value = caught instanceof Error ? caught.message : 'Publication failed.'
  } finally {
    publishing.value = false
  }
}
</script>

<template>
  <div class="content">
    <Panel title="Draft content" note="Saving a draft never alters what this object currently publishes.">
      <template #actions>
        <Chip v-if="view?.draft" tone="draft">Draft {{ view.draft.revision }}</Chip>
        <Chip v-else tone="neutral">No open draft</Chip>
      </template>

      <p v-if="error" class="msg msg--error" role="alert">{{ error }}</p>
      <p v-if="notice" class="msg msg--ok" role="status">{{ notice }}</p>
      <p v-if="loading" class="msg">Loading…</p>

      <form v-else class="form" @submit.prevent="saveDraft">
        <p v-if="!editable.length" class="msg">This Type's contract defines no editable fields.</p>

        <label v-for="field in editable" :key="field.field_key" class="form__field">
          <span class="form__label">
            {{ field.label }}
            <Chip v-if="field.required" tone="warn">required</Chip>
          </span>
          <input
            v-model="values[field.field_key]"
            :type="numeric(field.data_type) ? 'number' : 'text'"
            :step="numeric(field.data_type) ? (field.data_type === 'Int' ? '1' : 'any') : undefined"
            :inputmode="numeric(field.data_type) ? 'decimal' : undefined"
          />
          <span v-if="published[field.field_key] !== undefined" class="form__published">
            published: <span class="mono">{{ published[field.field_key] || '—' }}</span>
          </span>
        </label>

        <div v-if="editable.length" class="form__actions">
          <Btn type="submit" :loading="saving" :disabled="!dirty">Save draft</Btn>
          <Btn variant="primary" :disabled="!view?.draft" @click="openPublish">Review and publish</Btn>
        </div>
      </form>
    </Panel>

    <Panel v-if="confirming" title="Publish content" note="What this change touches, before it becomes active.">
      <template #actions>
        <Btn size="sm" variant="ghost" @click="confirming = false">Cancel</Btn>
      </template>

      <ImpactPreview :report="impact" :loading="impactLoading" />

      <div class="confirm">
        <Btn
          variant="primary"
          :loading="publishing"
          :disabled="impactLoading || impact?.decision === 'block'"
          @click="confirmPublish"
        >
          {{ impact?.decision === 'warn' ? 'Publish anyway' : 'Publish' }}
        </Btn>
        <p v-if="impact?.decision === 'block'" class="confirm__note">
          Resolve the blocking finding above before publishing.
        </p>
      </div>
    </Panel>
  </div>
</template>

<style scoped>
.content {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.msg {
  font-size: 12.5px;
  color: var(--ink-soft);
  margin-bottom: 12px;
}

.msg--error {
  padding: 9px 12px;
  border-radius: var(--radius);
  background: var(--block-wash);
  border: 1px solid var(--block-rule);
  color: var(--block);
}

.msg--ok {
  padding: 9px 12px;
  border-radius: var(--radius);
  background: var(--allow-wash);
  border: 1px solid var(--allow-rule);
  color: var(--allow);
}

.form {
  display: flex;
  flex-direction: column;
  gap: 14px;
  max-width: 560px;
}

.form__field {
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.form__label {
  display: flex;
  align-items: center;
  gap: 7px;
  font-size: 12.5px;
  font-weight: 500;
}

.form__field input {
  padding: 7px 11px;
  border-radius: var(--radius);
  border: 1px solid var(--rule-strong);
  background: var(--ground);
  font-size: 13px;
}

.form__published {
  font-size: 11px;
  color: var(--ink-faint);
}

.form__actions {
  display: flex;
  gap: 8px;
  margin-top: 4px;
}

.confirm {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-top: 16px;
  padding-top: 16px;
  border-top: 1px solid var(--rule);
}

.confirm__note {
  font-size: 12px;
  color: var(--block);
}
</style>
