<script setup lang="ts">
import { computed, nextTick, onMounted, reactive, ref, watch } from 'vue'
import { RouterLink, useRouter } from 'vue-router'

import Btn from '../../components/ui/Btn.vue'
import ChoiceSelect from '../../components/ui/ChoiceSelect.vue'
import * as api from '../../lib/api'

type DraftField = {
  id: string
  name: string
  key: string
  keyEdited: boolean
  dataType: string
  options: string
  instructions: string
  required: boolean
}

type DraftGroup = {
  id: string
  name: string
  key: string
  keyEdited: boolean
  instructions: string
  repeatable: boolean
  fields: DraftField[]
}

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
const workingTemplate = ref<api.ObjectTypeAggregate | null>(null)

const basics = reactive({
  kind: '',
  name: '',
  code: '',
  prefix: '',
})

const groups = reactive<DraftGroup[]>([])
let sequence = 0

const kindOptions = computed(() =>
  kinds.value
    .filter((kind) => kind.enabled)
    .map((kind) => ({ value: kind.name, label: kind.kind_name || kind.name })),
)

const dataTypeOptions = [
  { value: 'Data', label: 'Short text' },
  { value: 'Small Text', label: 'Text' },
  { value: 'Long Text', label: 'Long text' },
  { value: 'Int', label: 'Whole number' },
  { value: 'Float', label: 'Number' },
  { value: 'Currency', label: 'Currency' },
  { value: 'Check', label: 'Yes or no' },
  { value: 'Date', label: 'Date' },
  { value: 'Datetime', label: 'Date and time' },
  { value: 'Select', label: 'Choice list' },
  { value: 'Link', label: 'Linked record' },
  { value: 'User', label: 'User' },
  { value: 'JSON', label: 'Structured data' },
]

const errorEntries = computed(() => Object.entries(errors.value))
const fieldCount = computed(() => groups.reduce((total, group) => total + group.fields.length, 0))

watch(
  () => basics.name,
  (name) => {
    if (!codeEdited.value) basics.code = toCode(name)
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

function localId(prefix: string) {
  sequence += 1
  return `${prefix}-${sequence}`
}

function toCode(value: string) {
  return value
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
}

function toKey(value: string) {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
}

function addGroup() {
  const group: DraftGroup = {
    id: localId('group'),
    name: '',
    key: '',
    keyEdited: false,
    instructions: '',
    repeatable: false,
    fields: [],
  }
  groups.push(group)
  addField(group)
  nextTick(() => document.querySelector<HTMLInputElement>(`#${group.id}-name`)?.focus())
}

function removeGroup(group: DraftGroup) {
  groups.splice(groups.indexOf(group), 1)
}

function addField(group: DraftGroup) {
  const field: DraftField = {
    id: localId('field'),
    name: '',
    key: '',
    keyEdited: false,
    dataType: 'Data',
    options: '',
    instructions: '',
    required: false,
  }
  group.fields.push(field)
}

function removeField(group: DraftGroup, field: DraftField) {
  group.fields.splice(group.fields.indexOf(field), 1)
}

function syncGroupKey(group: DraftGroup) {
  if (!group.keyEdited) group.key = toKey(group.name)
}

function syncFieldKey(field: DraftField) {
  if (!field.keyEdited) field.key = toKey(field.name)
}

function errorFor(id: string) {
  return errors.value[id]
}

function validateBasics() {
  const next: Record<string, string> = {}
  if (!basics.kind) next['template-kind'] = 'Choose the Object Kind this type belongs to.'
  if (!basics.name.trim()) next['template-name'] = 'Enter an Object Type name.'
  if (!basics.code.trim()) next['template-code'] = 'Enter an Object Type code.'
  else if (!/^[A-Z0-9_-]+$/.test(basics.code)) {
    next['template-code'] = 'Use uppercase letters, numbers, underscores, or hyphens.'
  }
  errors.value = next
  return !Object.keys(next).length
}

function validateFields() {
  const next: Record<string, string> = {}
  if (!groups.length) next['field-groups'] = 'Add at least one field group.'
  for (const group of groups) {
    if (!group.name.trim()) next[`${group.id}-name`] = 'Enter a group name.'
    if (!group.key.trim()) next[`${group.id}-key`] = 'Enter a group key.'
    if (!group.fields.length) next[`${group.id}-fields`] = 'Add at least one field to this group.'
    for (const field of group.fields) {
      if (!field.name.trim()) next[`${field.id}-name`] = 'Enter a field name.'
      if (!field.key.trim()) next[`${field.id}-key`] = 'Enter a field key.'
      if ((field.dataType === 'Select' || field.dataType === 'Link') && !field.options.trim()) {
        next[`${field.id}-options`] =
          field.dataType === 'Select' ? 'Enter one choice per line.' : 'Enter the linked record type.'
      }
    }
  }
  errors.value = next
  return !Object.keys(next).length
}

async function focusErrors() {
  await nextTick()
  errorSummary.value?.focus()
}

async function nextStep() {
  const valid = step.value === 1 ? validateBasics() : validateFields()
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
  if (!validateBasics()) {
    step.value = 1
    await focusErrors()
    return
  }
  if (!validateFields()) {
    step.value = 2
    await focusErrors()
    return
  }

  submitting.value = true
  submitError.value = ''
  try {
    let template = workingTemplate.value
    if (!template) {
      template = await api.createObjectType({
        object_kind: basics.kind,
        type_code: basics.code,
        type_name: basics.name.trim(),
        default_code_prefix: basics.prefix.trim() || undefined,
      })
      workingTemplate.value = template
    }

    for (const group of groups) {
      let savedGroup = template.groups.find((candidate) => candidate.database_name === group.key)
      if (!savedGroup) {
        template = await api.createObjectTypeGroup({
          object_kind: basics.kind,
          name: template.name,
          expected_modified: template.modified,
          friendly_name: group.name.trim(),
          database_name: group.key.trim(),
          instructions: group.instructions.trim() || undefined,
          repeatable: group.repeatable,
        })
        workingTemplate.value = template
        savedGroup = template.groups.find((candidate) => candidate.database_name === group.key)
      }
      if (!savedGroup) throw new Error(`The ${group.name} field group could not be created.`)

      for (const field of group.fields) {
        if (savedGroup.fields.some((candidate) => candidate.field_key === field.key)) continue
        template = await api.createObjectTypeField({
          object_kind: basics.kind,
          name: template.name,
          expected_modified: template.modified,
          group_id: savedGroup.group_id,
          friendly_name: field.name.trim(),
          field_key: field.key.trim(),
          data_type: field.dataType,
          options: field.options.trim() || undefined,
          instructions: field.instructions.trim() || undefined,
          required: field.required,
        })
        workingTemplate.value = template
        savedGroup = template.groups.find((candidate) => candidate.database_name === group.key) ?? savedGroup
      }
    }

    await api.publishObjectType(basics.kind, template.name, template.modified)
    await router.push({
      name: 'templates.objects.detail',
      params: { objectKind: basics.kind, objectType: template.name },
      query: { created: '1' },
    })
  } catch (caught) {
    submitError.value = caught instanceof Error ? caught.message : 'The Object Type could not be published.'
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <section class="template-builder" aria-labelledby="new-object-template-heading">
    <header class="template-builder__head">
      <RouterLink :to="{ name: 'templates.objects' }" class="settings-back">
        <svg viewBox="0 0 20 20" aria-hidden="true"><path d="m12 5-5 5 5 5" /></svg>
        Object Types
      </RouterLink>
      <h1 id="new-object-template-heading">New Object Type</h1>
    </header>

    <ol class="template-steps" aria-label="Object Type creation progress">
      <li :class="{ 'template-steps__active': step === 1, 'template-steps__done': step > 1 }">
        <span>1</span> Basics
      </li>
      <li :class="{ 'template-steps__active': step === 2, 'template-steps__done': step > 2 }">
        <span>2</span> Fields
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
        <legend>Object Type basics</legend>
        <div class="template-form__grid">
          <label class="template-field" for="template-kind">
            <span>Object Kind</span>
            <ChoiceSelect
              id="template-kind"
              v-model="basics.kind"
              :options="kindOptions"
              placeholder="Choose an Object Kind"
              :allow-empty="false"
              :disabled="loadingKinds"
              :invalid="Boolean(errorFor('template-kind'))"
              described-by="template-kind-hint template-kind-error"
            />
            <small id="template-kind-hint">The category of bank-owned objects this type defines.</small>
            <small v-if="errorFor('template-kind')" id="template-kind-error" class="template-field__error">
              {{ errorFor('template-kind') }}
            </small>
          </label>

          <label class="template-field" for="template-name">
            <span>Object Type name</span>
            <input
              id="template-name"
              v-model="basics.name"
              type="text"
              autocomplete="off"
              placeholder="Example: Acquisition offer"
              :aria-invalid="Boolean(errorFor('template-name')) || undefined"
              aria-describedby="template-name-hint template-name-error"
            />
            <small id="template-name-hint">Shown when people create a new business object.</small>
            <small v-if="errorFor('template-name')" id="template-name-error" class="template-field__error">
              {{ errorFor('template-name') }}
            </small>
          </label>

          <label class="template-field" for="template-prefix">
            <span>Object code prefix <em>Optional</em></span>
            <input
              id="template-prefix"
              v-model="basics.prefix"
              type="text"
              autocomplete="off"
              placeholder="Example: ACQ"
            />
            <small>Used when Ledger assigns codes to objects created from this Object Type.</small>
          </label>
        </div>

        <details class="template-technical">
          <summary>Technical details</summary>
          <label class="template-field" for="template-code">
            <span>Object Type code</span>
            <input
              id="template-code"
              v-model="basics.code"
              class="mono"
              type="text"
              autocomplete="off"
              :aria-invalid="Boolean(errorFor('template-code')) || undefined"
              aria-describedby="template-code-hint template-code-error"
              @input="codeEdited = true"
            />
            <small id="template-code-hint">Automatically generated; used by integrations and system records.</small>
            <small v-if="errorFor('template-code')" id="template-code-error" class="template-field__error">
              {{ errorFor('template-code') }}
            </small>
          </label>
        </details>
      </fieldset>

      <section v-show="step === 2" class="template-form__section" aria-labelledby="template-fields-heading">
        <div class="template-form__section-head">
          <div>
            <h2 id="template-fields-heading">Fields</h2>
            <p>Group the information people will enter for each business object.</p>
          </div>
          <Btn size="sm" :disabled="submitting" @click="addGroup">Add field group</Btn>
        </div>

        <div v-if="!groups.length" id="field-groups" class="template-form__empty">
          <p>No field groups yet.</p>
          <Btn @click="addGroup">Add field group</Btn>
          <small v-if="errorFor('field-groups')" class="template-field__error">
            {{ errorFor('field-groups') }}
          </small>
        </div>

        <article v-for="(group, groupIndex) in groups" :key="group.id" class="field-group">
          <header class="field-group__head">
            <h3>Field group {{ groupIndex + 1 }}</h3>
            <button type="button" class="template-text-action template-text-action--danger" @click="removeGroup(group)">
              Remove group
            </button>
          </header>

          <div class="template-form__grid">
            <label class="template-field" :for="`${group.id}-name`">
              <span>Group name</span>
              <input
                :id="`${group.id}-name`"
                v-model="group.name"
                type="text"
                placeholder="Example: Eligibility"
                :aria-invalid="Boolean(errorFor(`${group.id}-name`)) || undefined"
                :aria-describedby="`${group.id}-name-error`"
                @input="syncGroupKey(group)"
              />
              <small v-if="errorFor(`${group.id}-name`)" :id="`${group.id}-name-error`" class="template-field__error">
                {{ errorFor(`${group.id}-name`) }}
              </small>
            </label>

            <label class="template-field" :for="`${group.id}-instructions`">
              <span>Guidance <em>Optional</em></span>
              <input
                :id="`${group.id}-instructions`"
                v-model="group.instructions"
                type="text"
                placeholder="What belongs in this group"
              />
            </label>
          </div>

          <label class="template-check" :for="`${group.id}-repeatable`">
            <input :id="`${group.id}-repeatable`" v-model="group.repeatable" type="checkbox" />
            Allow multiple entries in this group
          </label>

          <details class="template-technical">
            <summary>Technical details</summary>
            <label class="template-field" :for="`${group.id}-key`">
              <span>Group key</span>
              <input
                :id="`${group.id}-key`"
                v-model="group.key"
                class="mono"
                type="text"
                :aria-invalid="Boolean(errorFor(`${group.id}-key`)) || undefined"
                :aria-describedby="`${group.id}-key-error`"
                @input="group.keyEdited = true"
              />
              <small v-if="errorFor(`${group.id}-key`)" :id="`${group.id}-key-error`" class="template-field__error">
                {{ errorFor(`${group.id}-key`) }}
              </small>
            </label>
          </details>

          <div class="field-group__fields">
            <article v-for="(field, fieldIndex) in group.fields" :key="field.id" class="template-field-row">
              <header>
                <h4>Field {{ fieldIndex + 1 }}</h4>
                <button
                  type="button"
                  class="template-text-action template-text-action--danger"
                  @click="removeField(group, field)"
                >
                  Remove field
                </button>
              </header>

              <div class="template-form__grid template-form__grid--fields">
                <label class="template-field" :for="`${field.id}-name`">
                  <span>Field name</span>
                  <input
                    :id="`${field.id}-name`"
                    v-model="field.name"
                    type="text"
                    placeholder="Example: Account"
                    :aria-invalid="Boolean(errorFor(`${field.id}-name`)) || undefined"
                    :aria-describedby="`${field.id}-name-error`"
                    @input="syncFieldKey(field)"
                  />
                  <small v-if="errorFor(`${field.id}-name`)" :id="`${field.id}-name-error`" class="template-field__error">
                    {{ errorFor(`${field.id}-name`) }}
                  </small>
                </label>

                <label class="template-field" :for="`${field.id}-type`">
                  <span>Information type</span>
                  <ChoiceSelect
                    :id="`${field.id}-type`"
                    v-model="field.dataType"
                    :options="dataTypeOptions"
                    :allow-empty="false"
                  />
                </label>

                <label
                  v-if="field.dataType === 'Select' || field.dataType === 'Link'"
                  class="template-field"
                  :for="`${field.id}-options`"
                >
                  <span>{{ field.dataType === 'Select' ? 'Choices' : 'Linked record type' }}</span>
                  <textarea
                    v-if="field.dataType === 'Select'"
                    :id="`${field.id}-options`"
                    v-model="field.options"
                    rows="3"
                    placeholder="One choice per line"
                    :aria-invalid="Boolean(errorFor(`${field.id}-options`)) || undefined"
                    :aria-describedby="`${field.id}-options-error`"
                  />
                  <input
                    v-else
                    :id="`${field.id}-options`"
                    v-model="field.options"
                    type="text"
                    placeholder="Example: User"
                    :aria-invalid="Boolean(errorFor(`${field.id}-options`)) || undefined"
                    :aria-describedby="`${field.id}-options-error`"
                  />
                  <small v-if="errorFor(`${field.id}-options`)" :id="`${field.id}-options-error`" class="template-field__error">
                    {{ errorFor(`${field.id}-options`) }}
                  </small>
                </label>
              </div>

              <div class="template-field-row__options">
                <label class="template-check" :for="`${field.id}-required`">
                  <input :id="`${field.id}-required`" v-model="field.required" type="checkbox" />
                  Required
                </label>
                <details class="template-technical template-technical--inline">
                  <summary>Technical details</summary>
                  <label class="template-field" :for="`${field.id}-key`">
                    <span>Field key</span>
                    <input
                      :id="`${field.id}-key`"
                      v-model="field.key"
                      class="mono"
                      type="text"
                      :aria-invalid="Boolean(errorFor(`${field.id}-key`)) || undefined"
                      :aria-describedby="`${field.id}-key-error`"
                      @input="field.keyEdited = true"
                    />
                    <small v-if="errorFor(`${field.id}-key`)" :id="`${field.id}-key-error`" class="template-field__error">
                      {{ errorFor(`${field.id}-key`) }}
                    </small>
                  </label>
                </details>
              </div>
            </article>
          </div>

          <Btn size="sm" @click="addField(group)">Add field</Btn>
          <small v-if="errorFor(`${group.id}-fields`)" :id="`${group.id}-fields`" class="template-field__error">
            {{ errorFor(`${group.id}-fields`) }}
          </small>
        </article>
      </section>

      <section v-show="step === 3" class="template-form__section" aria-labelledby="template-review-heading">
        <div class="template-form__section-head">
          <div>
            <h2 id="template-review-heading">Review</h2>
            <p>Publishing makes this Object Type available when creating business objects. Business classification rules are configured next.</p>
          </div>
        </div>

        <dl class="template-review">
          <div><dt>Object Type</dt><dd>{{ basics.name }}</dd></div>
          <div><dt>Object Kind</dt><dd>{{ basics.kind }}</dd></div>
          <div><dt>Field groups</dt><dd>{{ groups.length }}</dd></div>
          <div><dt>Fields</dt><dd>{{ fieldCount }}</dd></div>
        </dl>

        <div class="template-review__groups">
          <article v-for="group in groups" :key="group.id">
            <h3>{{ group.name }}</h3>
            <span v-if="group.repeatable">Repeatable group</span>
            <ul>
              <li v-for="field in group.fields" :key="field.id">
                <strong>{{ field.name }}</strong>
                <span>{{ dataTypeOptions.find((option) => option.value === field.dataType)?.label }}</span>
                <span v-if="field.required">Required</span>
              </li>
            </ul>
          </article>
        </div>

        <p v-if="submitError" class="settings-error" role="alert">{{ submitError }} You can retry without losing this form.</p>
      </section>

      <footer class="template-form__actions">
        <Btn v-if="step > 1" :disabled="submitting" @click="previousStep">Back</Btn>
        <span class="template-form__spacer" />
        <RouterLink v-if="step === 1" :to="{ name: 'templates.objects' }" class="template-cancel">Cancel</RouterLink>
        <Btn v-if="step < 3" variant="primary" type="submit">Continue</Btn>
        <Btn v-else variant="primary" type="submit" :loading="submitting">Create and publish</Btn>
      </footer>
    </form>
  </section>
</template>

<style src="./settings.css"></style>
<style src="./template-form.css"></style>
