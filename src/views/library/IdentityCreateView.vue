<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import { RouterLink, useRouter } from 'vue-router'

import AdministrationNav from '../../components/administration/AdministrationNav.vue'
import LinkedRecordSelect from '../../components/object/LinkedRecordSelect.vue'
import Btn from '../../components/ui/Btn.vue'
import Panel from '../../components/ui/Panel.vue'
import * as api from '../../lib/api'
import { CommandError } from '../../lib/client'

const router = useRouter()
const identityType = ref<api.IdentityType | ''>('')
const saving = ref(false)
const formError = ref('')
const fieldErrors = ref<Record<string, string>>({})
const form = reactive({
  display_name: '',
  email: '',
  department: '',
  purpose: '',
  accountable_user: '',
  owning_team: '',
})

const identityTypes: Array<{ value: api.IdentityType; label: string; note: string }> = [
  { value: 'Person', label: 'Person', note: 'A human operator' },
  { value: 'Managed Agent', label: 'Managed agent', note: 'Accountable automation' },
  { value: 'Service Account', label: 'Service account', note: 'A system integration' },
]

const submitLabel = computed(() => {
  if (identityType.value === 'Managed Agent') return 'Add managed agent'
  if (identityType.value === 'Service Account') return 'Add service account'
  return 'Add person'
})

function chooseType(type: api.IdentityType) {
  identityType.value = type
  formError.value = ''
  fieldErrors.value = {}
}

function errorFor(field: string) {
  return fieldErrors.value[field] ?? ''
}

async function submit() {
  if (!identityType.value) return
  saving.value = true
  formError.value = ''
  fieldErrors.value = {}
  try {
    const created = await api.createIdentity({
      identity_type: identityType.value,
      display_name: form.display_name.trim(),
      email: form.email.trim() || undefined,
      department: form.department.trim() || undefined,
      purpose: form.purpose.trim() || undefined,
      accountable_user: form.accountable_user || undefined,
      owning_team: form.owning_team.trim() || undefined,
    })
    await router.push({ name: 'library.identities.detail', params: { identityId: created.identity_id } })
  } catch (caught) {
    if (caught instanceof CommandError) {
      fieldErrors.value = Object.fromEntries(
        caught.fieldErrors.map((fieldError) => [fieldError.path, fieldError.message]),
      )
      formError.value = caught.message
    } else {
      formError.value = caught instanceof Error ? caught.message : 'The identity could not be created.'
    }
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <section class="identity-create" aria-labelledby="identity-create-heading">
    <AdministrationNav />
    <header class="library-activity__head">
      <div class="library-activity__heading">
        <RouterLink :to="{ name: 'library.identities' }" class="library-back">
          <svg viewBox="0 0 20 20" aria-hidden="true"><path d="m12.5 4-6 6 6 6" /></svg>
          Identity &amp; access
        </RouterLink>
        <h1 id="identity-create-heading">Add identity</h1>
      </div>
    </header>

    <Panel title="Identity type" note="Choose the actor Ledger will manage.">
      <div class="identity-choice-grid">
        <button
          v-for="type in identityTypes"
          :key="type.value"
          type="button"
          class="identity-choice"
          :class="{ 'identity-choice--active': identityType === type.value }"
          :aria-pressed="identityType === type.value"
          @click="chooseType(type.value)"
        >
          <span class="identity-choice__radio" aria-hidden="true" />
          <span>
            <strong>{{ type.label }}</strong>
            <small>{{ type.note }}</small>
          </span>
        </button>
      </div>
    </Panel>

    <form v-if="identityType" novalidate @submit.prevent="submit">
      <Panel :title="`${identityType} details`">
        <div v-if="formError" class="identity-form__error" role="alert">{{ formError }}</div>

        <div class="identity-form__grid">
          <label class="identity-field identity-field--wide" for="identity-name">
            <span class="identity-field__label">Display name</span>
            <input
              id="identity-name"
              v-model="form.display_name"
              type="text"
              autocomplete="off"
              :aria-invalid="Boolean(errorFor('display_name')) || undefined"
              :aria-describedby="errorFor('display_name') ? 'identity-name-error' : undefined"
              required
            />
            <small v-if="errorFor('display_name')" id="identity-name-error" class="identity-field__error">
              {{ errorFor('display_name') }}
            </small>
          </label>

          <template v-if="identityType === 'Person'">
            <label class="identity-field" for="identity-email">
              <span class="identity-field__label">Email</span>
              <input
                id="identity-email"
                v-model="form.email"
                type="email"
                autocomplete="email"
                :aria-invalid="Boolean(errorFor('email')) || undefined"
                :aria-describedby="errorFor('email') ? 'identity-email-error' : undefined"
                required
              />
              <small v-if="errorFor('email')" id="identity-email-error" class="identity-field__error">
                {{ errorFor('email') }}
              </small>
            </label>

            <label class="identity-field" for="identity-department">
              <span class="identity-field__label">Department <em>Optional</em></span>
              <input id="identity-department" v-model="form.department" type="text" autocomplete="organization" />
            </label>
          </template>

          <template v-else>
            <label class="identity-field identity-field--wide" for="identity-purpose">
              <span class="identity-field__label">Purpose</span>
              <textarea
                id="identity-purpose"
                v-model="form.purpose"
                rows="3"
                :aria-invalid="Boolean(errorFor('purpose')) || undefined"
                :aria-describedby="errorFor('purpose') ? 'identity-purpose-error' : undefined"
                required
              />
              <small v-if="errorFor('purpose')" id="identity-purpose-error" class="identity-field__error">
                {{ errorFor('purpose') }}
              </small>
            </label>

            <label v-if="identityType === 'Managed Agent'" class="identity-field identity-field--wide" for="identity-owner">
              <span class="identity-field__label">Accountable person</span>
              <LinkedRecordSelect
                id="identity-owner"
                v-model="form.accountable_user"
                target-doctype="User"
                :invalid="Boolean(errorFor('accountable_user'))"
                :described-by="errorFor('accountable_user') ? 'identity-owner-error' : undefined"
                required
              />
              <small v-if="errorFor('accountable_user')" id="identity-owner-error" class="identity-field__error">
                {{ errorFor('accountable_user') }}
              </small>
            </label>

            <label v-else class="identity-field identity-field--wide" for="identity-team">
              <span class="identity-field__label">Owning team</span>
              <input
                id="identity-team"
                v-model="form.owning_team"
                type="text"
                autocomplete="organization"
                :aria-invalid="Boolean(errorFor('owning_team')) || undefined"
                :aria-describedby="errorFor('owning_team') ? 'identity-team-error' : undefined"
                required
              />
              <small v-if="errorFor('owning_team')" id="identity-team-error" class="identity-field__error">
                {{ errorFor('owning_team') }}
              </small>
            </label>
          </template>
        </div>

        <p v-if="identityType !== 'Person'" class="identity-form__note">
          This identity will be active in the directory as soon as it is created.
        </p>

        <div class="identity-form__actions">
          <RouterLink :to="{ name: 'library.identities' }" class="identity-secondary-link">Cancel</RouterLink>
          <Btn type="submit" variant="primary" :loading="saving">{{ submitLabel }}</Btn>
        </div>
      </Panel>
    </form>
  </section>
</template>
