<script setup lang="ts">
import { computed, nextTick, reactive, ref, watch } from 'vue'
import { RouterLink, useRouter } from 'vue-router'

import AdministrationNav from '../../components/administration/AdministrationNav.vue'
import Btn from '../../components/ui/Btn.vue'
import * as api from '../../lib/api'
import { CommandError } from '../../lib/client'

const router = useRouter()
const submitting = ref(false)
const submitError = ref('')
const errors = ref<Record<string, string>>({})
const errorSummary = ref<HTMLElement | null>(null)
const codeEdited = ref(false)
const form = reactive({
  name: '',
  code: '',
  description: '',
  enabled: true,
})

const errorEntries = computed(() => Object.entries(errors.value))

watch(
  () => form.name,
  (name) => {
    if (!codeEdited.value) form.code = toCode(name)
  },
)

function toCode(value: string) {
  return value
    .trim()
    .split(/[^A-Za-z0-9]+/)
    .filter(Boolean)
    .map((part) => `${part.charAt(0).toUpperCase()}${part.slice(1)}`)
    .join('')
}

function validate() {
  const next: Record<string, string> = {}
  if (!form.name.trim()) next['collection-name'] = 'Enter an Object Kind name.'
  if (!form.code.trim()) next['collection-code'] = 'Enter an Object Kind code.'
  else if (!/^[A-Z][A-Za-z0-9]*$/.test(form.code)) {
    next['collection-code'] = 'Use CamelCase starting with a capital letter, such as Disclosure.'
  }
  errors.value = next
  return !Object.keys(next).length
}

async function focusErrors() {
  await nextTick()
  errorSummary.value?.focus()
}

async function createObjectKind() {
  submitError.value = ''
  if (!validate()) {
    await focusErrors()
    return
  }

  submitting.value = true
  try {
    const created = await api.createObjectKind({
      kind_code: form.code.trim(),
      kind_name: form.name.trim(),
      description: form.description.trim() || undefined,
      enabled: form.enabled,
    })
    await router.push({ name: 'administration.object-kinds', query: { created: created.kind_name } })
  } catch (caught) {
    if (caught instanceof CommandError && caught.fieldErrors.length) {
      errors.value = Object.fromEntries(
        caught.fieldErrors.map((entry) => [`collection-${entry.path.replace('kind_', '')}`, entry.message]),
      )
      await focusErrors()
    }
    submitError.value = caught instanceof Error ? caught.message : 'The Object Kind could not be created.'
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <section class="template-builder" aria-labelledby="new-collection-heading">
    <AdministrationNav />
    <header class="template-builder__head">
      <RouterLink :to="{ name: 'administration.object-kinds' }" class="settings-back">
        <svg viewBox="0 0 20 20" aria-hidden="true"><path d="m12 5-5 5 5 5" /></svg>
        Supported Object Kinds
      </RouterLink>
      <h1 id="new-collection-heading">New Object Kind</h1>
    </header>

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

    <form class="template-form" @submit.prevent="createObjectKind">
      <fieldset class="template-form__section" :disabled="submitting">
        <legend>Object Kind details</legend>
        <p class="collection-intro">
          Object Kinds identify the categories of bank-owned objects this deployment supports.
        </p>

        <div class="template-form__grid">
          <label class="template-field" for="collection-name">
            <span>Object Kind name</span>
            <input
              id="collection-name"
              v-model="form.name"
              type="text"
              autocomplete="off"
              placeholder="Example: Disclosure"
              :aria-invalid="Boolean(errors['collection-name']) || undefined"
              aria-describedby="collection-name-hint collection-name-error"
            />
            <small id="collection-name-hint">Shown in the Landscape and Design workspaces.</small>
            <small v-if="errors['collection-name']" id="collection-name-error" class="template-field__error">
              {{ errors['collection-name'] }}
            </small>
          </label>

          <label class="template-field" for="collection-code">
            <span>Object Kind code</span>
            <input
              id="collection-code"
              v-model="form.code"
              class="mono"
              type="text"
              autocomplete="off"
              placeholder="Disclosure"
              :aria-invalid="Boolean(errors['collection-code']) || undefined"
              aria-describedby="collection-code-hint collection-code-error"
              @input="codeEdited = true"
            />
            <small id="collection-code-hint">Stable CamelCase identifier used by integrations.</small>
            <small v-if="errors['collection-code']" id="collection-code-error" class="template-field__error">
              {{ errors['collection-code'] }}
            </small>
          </label>
        </div>

        <label class="template-field" for="collection-description">
          <span>Business meaning <em>Optional</em></span>
          <textarea
            id="collection-description"
            v-model="form.description"
            rows="4"
            placeholder="Describe which bank-owned objects belong to this kind."
          />
          <small>Helps Object Type authors distinguish this kind from other supported categories.</small>
        </label>

        <label class="template-check" for="collection-enabled">
          <input id="collection-enabled" v-model="form.enabled" type="checkbox" />
          <span>Make this Object Kind available immediately</span>
        </label>

        <p v-if="submitError" class="settings-error" role="alert">{{ submitError }}</p>
      </fieldset>

      <footer class="template-form__actions">
        <RouterLink :to="{ name: 'administration.object-kinds' }" class="template-cancel">Cancel</RouterLink>
        <span class="template-form__spacer" />
        <Btn type="submit" variant="primary" :loading="submitting">Create Object Kind</Btn>
      </footer>
    </form>
  </section>
</template>

<style src="./template-form.css"></style>
<style scoped>
.collection-intro {
  max-width: 68ch;
  margin-top: -8px;
  color: var(--ink-soft);
  font-size: 12.5px;
  line-height: 1.55;
}
</style>
