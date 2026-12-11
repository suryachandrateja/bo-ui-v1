<script setup lang="ts">
import { computed, nextTick, onMounted, reactive, ref, watch } from 'vue'
import { RouterLink, useRouter } from 'vue-router'

import Btn from '../../components/ui/Btn.vue'
import ChoiceSelect from '../../components/ui/ChoiceSelect.vue'
import * as api from '../../lib/api'

const router = useRouter()
const step = ref(1)
const kinds = ref<api.Kind[]>([])
const loadingKinds = ref(true)
const loadError = ref('')
const submitting = ref(false)
const submitError = ref('')
const errors = ref<Record<string, string>>({})
const errorSummary = ref<HTMLElement | null>(null)
const codeEdited = ref(false)
const workingLinkCode = ref('')

const connection = reactive({
  name: '',
  code: '',
  forwardLabel: '',
  inverseLabel: '',
  sourceKind: '',
  targetKind: '',
  cardinality: 'N:N' as '1:1' | '1:N' | 'N:1' | 'N:N',
  versionBehavior: 'Reference' as 'Reference' | 'Versioned Dependency',
  dependentEndpoint: 'Source' as 'Source' | 'Target',
  cascadeAllowed: false,
})

const kindOptions = computed(() =>
  kinds.value
    .filter((kind) => kind.enabled)
    .map((kind) => ({ value: kind.name, label: kind.kind_name || kind.name })),
)

const cardinalityOptions = [
  { value: '1:1', label: 'One to one' },
  { value: '1:N', label: 'One source to many targets' },
  { value: 'N:1', label: 'Many sources to one target' },
  { value: 'N:N', label: 'Many to many' },
]

const versionBehaviorOptions = [
  { value: 'Reference', label: 'Reference only' },
  { value: 'Versioned Dependency', label: 'Pin an exact version' },
]

const dependentEndpointOptions = computed(() => [
  { value: 'Source', label: `${sourceLabel.value || 'Source'} depends on ${targetLabel.value || 'target'}` },
  { value: 'Target', label: `${targetLabel.value || 'Target'} depends on ${sourceLabel.value || 'source'}` },
])

const errorEntries = computed(() => Object.entries(errors.value))
const sourceLabel = computed(
  () => kindOptions.value.find((option) => option.value === connection.sourceKind)?.label || connection.sourceKind,
)
const targetLabel = computed(
  () => kindOptions.value.find((option) => option.value === connection.targetKind)?.label || connection.targetKind,
)
const cardinalityLabel = computed(
  () => cardinalityOptions.find((option) => option.value === connection.cardinality)?.label,
)

watch(
  () => connection.name,
  (name) => {
    if (!codeEdited.value) connection.code = toCode(name)
  },
)

onMounted(loadKinds)

async function loadKinds() {
  loadingKinds.value = true
  loadError.value = ''
  try {
    kinds.value = await api.listKinds()
  } catch (caught) {
    loadError.value = caught instanceof Error ? caught.message : 'We could not load supported Object Kinds.'
  } finally {
    loadingKinds.value = false
  }
}

function toCode(value: string) {
  return value
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
}

function errorFor(id: string) {
  return errors.value[id]
}

function validateRelationship() {
  const next: Record<string, string> = {}
  if (!connection.name.trim()) next['connection-name'] = 'Enter a relationship name.'
  if (!connection.forwardLabel.trim()) next['connection-forward'] = 'Enter the forward wording.'
  if (!connection.inverseLabel.trim()) next['connection-inverse'] = 'Enter the reverse wording.'
  if (!connection.code.trim()) next['connection-code'] = 'Enter a relationship code.'
  else if (!/^[A-Z0-9_-]+$/.test(connection.code)) {
    next['connection-code'] = 'Use uppercase letters, numbers, underscores, or hyphens.'
  }
  errors.value = next
  return !Object.keys(next).length
}

function validateScope() {
  const next: Record<string, string> = {}
  if (!connection.sourceKind) next['connection-source'] = 'Choose the source Object Kind.'
  if (!connection.targetKind) next['connection-target'] = 'Choose the target Object Kind.'
  if (!connection.cardinality) next['connection-cardinality'] = 'Choose how many records can be connected.'
  if (connection.versionBehavior === 'Versioned Dependency' && !connection.dependentEndpoint) {
    next['connection-dependent'] = 'Choose which side depends on the other.'
  }
  errors.value = next
  return !Object.keys(next).length
}

async function focusErrors() {
  await nextTick()
  errorSummary.value?.focus()
}

async function nextStep() {
  const valid = step.value === 1 ? validateRelationship() : validateScope()
  if (!valid) {
    await focusErrors()
    return
  }
  errors.value = {}
  step.value += 1
  window.scrollTo({ top: 0 })
}

function previousStep() {
  errors.value = {}
  submitError.value = ''
  step.value -= 1
  window.scrollTo({ top: 0 })
}

async function createAndPublish() {
  if (!validateRelationship()) {
    step.value = 1
    await focusErrors()
    return
  }
  if (!validateScope()) {
    step.value = 2
    await focusErrors()
    return
  }

  submitting.value = true
  submitError.value = ''
  try {
    if (!workingLinkCode.value) {
      await api.defineLink({
        link_code: connection.code,
        link_name: connection.name.trim(),
        forward_label: connection.forwardLabel.trim(),
        inverse_label: connection.inverseLabel.trim(),
        source_kinds: [connection.sourceKind],
        target_kinds: [connection.targetKind],
        preset: connection.cardinality,
        version_behavior: connection.versionBehavior,
        dependent_endpoint:
          connection.versionBehavior === 'Versioned Dependency' ? connection.dependentEndpoint : undefined,
        adoption_policy: 'Manual',
        cascade_allowed:
          connection.versionBehavior === 'Versioned Dependency' && connection.cascadeAllowed,
      })
      workingLinkCode.value = connection.code
    }
    await api.publishLinkDefinition(workingLinkCode.value)
    await router.push({ name: 'templates.connections', query: { created: connection.name.trim() } })
  } catch (caught) {
    submitError.value = caught instanceof Error ? caught.message : 'The Relationship Definition could not be published.'
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <section class="template-builder" aria-labelledby="new-connection-template-heading">
    <header class="template-builder__head">
      <RouterLink :to="{ name: 'templates.connections' }" class="settings-back">
        <svg viewBox="0 0 20 20" aria-hidden="true"><path d="m12 5-5 5 5 5" /></svg>
        Relationship Definitions
      </RouterLink>
      <h1 id="new-connection-template-heading">New Relationship Definition</h1>
    </header>

    <ol class="template-steps" aria-label="Relationship Definition creation progress">
      <li :class="{ 'template-steps__active': step === 1, 'template-steps__done': step > 1 }">
        <span>1</span> Relationship
      </li>
      <li :class="{ 'template-steps__active': step === 2, 'template-steps__done': step > 2 }">
        <span>2</span> Scope
      </li>
      <li :class="{ 'template-steps__active': step === 3 }"><span>3</span> Review</li>
    </ol>

    <div v-if="loadError" class="settings-error" role="alert">
      <span>{{ loadError }}</span>
      <Btn size="sm" @click="loadKinds">Try again</Btn>
    </div>

    <div
      v-if="errorEntries.length"
      ref="errorSummary"
      class="template-errors"
      role="alert"
      tabindex="-1"
    >
      <strong>Check the highlighted information.</strong>
      <ul>
        <li v-for="([id, message]) in errorEntries" :key="id"><a :href="`#${id}`">{{ message }}</a></li>
      </ul>
    </div>

    <form v-if="!loadError" class="template-form" @submit.prevent="step < 3 ? nextStep() : createAndPublish()">
      <fieldset v-show="step === 1" class="template-form__section" :disabled="loadingKinds || submitting">
        <legend>Relationship</legend>
        <div class="template-form__grid">
          <label class="template-field" for="connection-name">
            <span>Relationship name</span>
            <input
              id="connection-name"
              v-model="connection.name"
              type="text"
              autocomplete="off"
              placeholder="Example: Product pricing"
              :aria-invalid="Boolean(errorFor('connection-name')) || undefined"
              aria-describedby="connection-name-hint connection-name-error"
            />
            <small id="connection-name-hint">How this relationship is identified in Design.</small>
            <small v-if="errorFor('connection-name')" id="connection-name-error" class="template-field__error">
              {{ errorFor('connection-name') }}
            </small>
          </label>

          <label class="template-field" for="connection-forward">
            <span>Forward wording</span>
            <input
              id="connection-forward"
              v-model="connection.forwardLabel"
              type="text"
              autocomplete="off"
              placeholder="Example: Priced by"
              :aria-invalid="Boolean(errorFor('connection-forward')) || undefined"
              aria-describedby="connection-forward-hint connection-forward-error"
            />
            <small id="connection-forward-hint">Read from the source toward the target.</small>
            <small v-if="errorFor('connection-forward')" id="connection-forward-error" class="template-field__error">
              {{ errorFor('connection-forward') }}
            </small>
          </label>

          <label class="template-field" for="connection-inverse">
            <span>Reverse wording</span>
            <input
              id="connection-inverse"
              v-model="connection.inverseLabel"
              type="text"
              autocomplete="off"
              placeholder="Example: Prices"
              :aria-invalid="Boolean(errorFor('connection-inverse')) || undefined"
              aria-describedby="connection-inverse-hint connection-inverse-error"
            />
            <small id="connection-inverse-hint">Read from the target back toward the source.</small>
            <small v-if="errorFor('connection-inverse')" id="connection-inverse-error" class="template-field__error">
              {{ errorFor('connection-inverse') }}
            </small>
          </label>
        </div>

        <details class="template-technical">
          <summary>Technical details</summary>
          <label class="template-field" for="connection-code">
            <span>Relationship code</span>
            <input
              id="connection-code"
              v-model="connection.code"
              class="mono"
              type="text"
              autocomplete="off"
              :aria-invalid="Boolean(errorFor('connection-code')) || undefined"
              aria-describedby="connection-code-hint connection-code-error"
              @input="codeEdited = true"
            />
            <small id="connection-code-hint">Automatically generated; used by integrations and system records.</small>
            <small v-if="errorFor('connection-code')" id="connection-code-error" class="template-field__error">
              {{ errorFor('connection-code') }}
            </small>
          </label>
        </details>
      </fieldset>

      <fieldset v-show="step === 2" class="template-form__section" :disabled="loadingKinds || submitting">
        <legend>Scope</legend>
        <div class="template-form__grid">
          <label class="template-field" for="connection-source">
            <span>Source Object Kind</span>
            <ChoiceSelect
              id="connection-source"
              v-model="connection.sourceKind"
              :options="kindOptions"
              placeholder="Choose an Object Kind"
              :allow-empty="false"
              :invalid="Boolean(errorFor('connection-source'))"
              described-by="connection-source-hint connection-source-error"
            />
            <small id="connection-source-hint">Where the connection starts.</small>
            <small v-if="errorFor('connection-source')" id="connection-source-error" class="template-field__error">
              {{ errorFor('connection-source') }}
            </small>
          </label>

          <label class="template-field" for="connection-target">
            <span>Target Object Kind</span>
            <ChoiceSelect
              id="connection-target"
              v-model="connection.targetKind"
              :options="kindOptions"
              placeholder="Choose an Object Kind"
              :allow-empty="false"
              :invalid="Boolean(errorFor('connection-target'))"
              described-by="connection-target-hint connection-target-error"
            />
            <small id="connection-target-hint">Where the connection points.</small>
            <small v-if="errorFor('connection-target')" id="connection-target-error" class="template-field__error">
              {{ errorFor('connection-target') }}
            </small>
          </label>

          <label class="template-field" for="connection-cardinality">
            <span>Allowed connections</span>
            <ChoiceSelect
              id="connection-cardinality"
              v-model="connection.cardinality"
              :options="cardinalityOptions"
              :allow-empty="false"
              :invalid="Boolean(errorFor('connection-cardinality'))"
              described-by="connection-cardinality-hint connection-cardinality-error"
            />
            <small id="connection-cardinality-hint">How many source and target objects can participate.</small>
            <small
              v-if="errorFor('connection-cardinality')"
              id="connection-cardinality-error"
              class="template-field__error"
            >
              {{ errorFor('connection-cardinality') }}
            </small>
          </label>

          <label class="template-field" for="connection-version-behavior">
            <span>Version behavior</span>
            <ChoiceSelect
              id="connection-version-behavior"
              v-model="connection.versionBehavior"
              :options="versionBehaviorOptions"
              :allow-empty="false"
              described-by="connection-version-behavior-hint"
            />
            <small id="connection-version-behavior-hint">
              References follow an item identity. Versioned dependencies remember the exact approved revision.
            </small>
          </label>

          <label
            v-if="connection.versionBehavior === 'Versioned Dependency'"
            class="template-field"
            for="connection-dependent"
          >
            <span>Dependency direction</span>
            <ChoiceSelect
              id="connection-dependent"
              v-model="connection.dependentEndpoint"
              :options="dependentEndpointOptions"
              :allow-empty="false"
              :invalid="Boolean(errorFor('connection-dependent'))"
              described-by="connection-dependent-hint connection-dependent-error"
            />
            <small id="connection-dependent-hint">The dependent item owns the pinned version.</small>
            <small v-if="errorFor('connection-dependent')" id="connection-dependent-error" class="template-field__error">
              {{ errorFor('connection-dependent') }}
            </small>
          </label>

          <label
            v-if="connection.versionBehavior === 'Versioned Dependency'"
            class="template-check template-form__full"
          >
            <input v-model="connection.cascadeAllowed" type="checkbox" />
            <span>
              Allow governed cascade
              <small>Users may prepare dependent revisions together in a reviewed change set.</small>
            </span>
          </label>
        </div>
      </fieldset>

      <section v-show="step === 3" class="template-form__section" aria-labelledby="connection-review-heading">
        <div class="template-form__section-head">
          <div>
            <h2 id="connection-review-heading">Review</h2>
            <p>Publishing makes this relationship available when connecting business objects.</p>
          </div>
        </div>

        <div class="connection-preview" aria-label="Relationship wording preview">
          <div>
            <span>Source</span>
            <strong>{{ sourceLabel }}</strong>
          </div>
          <p><span>{{ connection.forwardLabel }}</span><small>{{ connection.inverseLabel }} in reverse</small></p>
          <div>
            <span>Target</span>
            <strong>{{ targetLabel }}</strong>
          </div>
        </div>

        <dl class="template-review">
          <div><dt>Relationship Definition</dt><dd>{{ connection.name }}</dd></div>
          <div><dt>Source</dt><dd>{{ sourceLabel }}</dd></div>
          <div><dt>Target</dt><dd>{{ targetLabel }}</dd></div>
          <div><dt>Cardinality</dt><dd>{{ cardinalityLabel }}</dd></div>
          <div><dt>Version behavior</dt><dd>{{ connection.versionBehavior }}</dd></div>
          <div v-if="connection.versionBehavior === 'Versioned Dependency'">
            <dt>Dependent side</dt>
            <dd>{{ dependentEndpointOptions.find((option) => option.value === connection.dependentEndpoint)?.label }}</dd>
          </div>
          <div v-if="connection.versionBehavior === 'Versioned Dependency'">
            <dt>Governed cascade</dt><dd>{{ connection.cascadeAllowed ? 'Allowed' : 'Not allowed' }}</dd>
          </div>
        </dl>

        <p v-if="submitError" class="settings-error" role="alert">{{ submitError }} You can retry without losing this form.</p>
      </section>

      <footer class="template-form__actions">
        <Btn v-if="step > 1" :disabled="submitting" @click="previousStep">Back</Btn>
        <span class="template-form__spacer" />
        <RouterLink v-if="step === 1" :to="{ name: 'templates.connections' }" class="template-cancel">
          Cancel
        </RouterLink>
        <Btn v-if="step < 3" variant="primary" type="submit">Continue</Btn>
        <Btn v-else variant="primary" type="submit" :loading="submitting">Create and publish</Btn>
      </footer>
    </form>
  </section>
</template>

<style src="./settings.css"></style>
<style src="./template-form.css"></style>

<style scoped>
.template-form__full { grid-column: 1 / -1; }

.connection-preview {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(160px, auto) minmax(0, 1fr);
  align-items: center;
  gap: 20px;
  padding: 18px;
  border: 1px solid var(--rule);
  border-radius: var(--radius-lg);
  background: var(--surface-sunk);
}

.connection-preview > div {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
  padding: 14px;
  border: 1px solid var(--rule-strong);
  border-radius: var(--radius);
  background: var(--surface);
}

.connection-preview > div span {
  color: var(--ink-faint);
  font-family: var(--font-mono);
  font-size: 9px;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

.connection-preview > div strong {
  overflow-wrap: anywhere;
  font-size: 13px;
}

.connection-preview p {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 3px;
  color: var(--accent-strong);
  font-size: 12px;
  font-weight: 600;
  text-align: center;
}

.connection-preview p::before,
.connection-preview p::after {
  position: absolute;
  top: -7px;
  left: 0;
  width: 100%;
  height: 1px;
  background: var(--accent-soft);
  content: '';
}

.connection-preview p::after {
  top: -11px;
  right: 0;
  left: auto;
  width: 7px;
  height: 7px;
  border-top: 1px solid var(--accent);
  border-right: 1px solid var(--accent);
  background: transparent;
  transform: rotate(45deg);
}

.connection-preview p small {
  color: var(--ink-faint);
  font-size: 9.5px;
  font-weight: 400;
}

@media (max-width: 620px) {
  .connection-preview {
    grid-template-columns: minmax(0, 1fr);
    gap: 14px;
  }

  .connection-preview p { padding: 8px 0; }

  .connection-preview p::before {
    top: 50%;
    left: 12px;
    width: 1px;
    height: 100%;
    transform: translateY(-50%);
  }

  .connection-preview p::after { display: none; }
}
</style>
