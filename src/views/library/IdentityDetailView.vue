<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { RouterLink } from 'vue-router'

import AdministrationNav from '../../components/administration/AdministrationNav.vue'
import LinkedRecordSelect from '../../components/object/LinkedRecordSelect.vue'
import Btn from '../../components/ui/Btn.vue'
import Chip from '../../components/ui/Chip.vue'
import ChoiceSelect from '../../components/ui/ChoiceSelect.vue'
import ConfirmDialog from '../../components/ui/ConfirmDialog.vue'
import Empty from '../../components/ui/Empty.vue'
import Identifier from '../../components/ui/Identifier.vue'
import Panel from '../../components/ui/Panel.vue'
import * as api from '../../lib/api'

const props = defineProps<{ identityId: string }>()

const identity = ref<api.IdentityRow | null>(null)
const loading = ref(true)
const error = ref('')
const changingStatus = ref(false)
const confirmOpen = ref(false)
const accessFormOpen = ref(false)
const accessOptionsLoading = ref(false)
const grantingAccess = ref(false)
const revokingGrant = ref('')
const accessError = ref('')
const kinds = ref<api.Kind[]>([])
const objectTypes = ref<api.ObjectTypeRow[]>([])
const capability = ref<api.AccessCapability>('read')
const scope = ref<api.AccessScope>('Deployment')
const objectKind = ref('')
const objectType = ref('')

const accessLevels: Array<{
  value: api.AccessCapability
  label: string
  description: string
}> = [
  { value: 'read', label: 'View', description: 'Inspect records and connections.' },
  { value: 'author', label: 'Create and edit', description: 'Create or modify records.' },
  { value: 'publish', label: 'Publish', description: 'Approve and publish changes.' },
  { value: 'govern', label: 'Manage access', description: 'Grant and revoke permissions.' },
]

const accessScopes: Array<{ value: api.AccessScope; label: string; description: string }> = [
  { value: 'Deployment', label: 'Entire Ledger', description: 'Every business object.' },
  { value: 'Object Kind', label: 'Object Kind', description: 'One supported object category.' },
  { value: 'Object Type', label: 'Object Type', description: 'Objects governed by one Object Type.' },
]

const nextEnabled = computed(() => !identity.value?.enabled)
const statusAction = computed(() => (nextEnabled.value ? 'Activate identity' : 'Deactivate identity'))
const directGrants = computed(() => identity.value?.access_grants ?? [])
const strongestCapability = computed(() => identity.value?.capabilities.at(-1))
const kindOptions = computed(() =>
  kinds.value
    .filter((kind) => Boolean(kind.enabled))
    .map((kind) => ({ value: kind.name, label: kind.kind_name || kind.name })),
)
const templateOptions = computed(() =>
  objectTypes.value
    .filter((type) => type.definition_state !== 'Retired')
    .map((type) => ({
      value: type.name,
      label: type.type_name,
      description: `${type.object_kind} · ${type.name}`,
    })),
)
const canGrant = computed(() => {
  if (accessOptionsLoading.value || grantingAccess.value) return false
  if (scope.value === 'Object Kind') return Boolean(objectKind.value)
  if (scope.value === 'Object Type') return Boolean(objectType.value)
  return true
})
const accessPreview = computed(() => {
  const action = {
    read: 'view',
    author: 'create and edit',
    publish: 'publish',
    govern: 'manage access for',
  }[capability.value]
  if (scope.value === 'Object Kind') {
    const kind = kinds.value.find((item) => item.name === objectKind.value)
    return `Can ${action} all ${kind?.kind_name || objectKind.value || 'selected'} records in Ledger.`
  }
  if (scope.value === 'Object Type') {
    const type = objectTypes.value.find((item) => item.name === objectType.value)
    return `Can ${action} objects governed by ${type?.type_name || objectType.value || 'the selected Object Type'}.`
  }
  return `Can ${action} every business object in Ledger.`
})

onMounted(loadIdentity)
watch(() => props.identityId, loadIdentity)

async function loadIdentity() {
  loading.value = true
  error.value = ''
  identity.value = null
  try {
    identity.value = await api.getIdentity(props.identityId)
  } catch (caught) {
    error.value = caught instanceof Error ? caught.message : 'We could not load this identity.'
  } finally {
    loading.value = false
  }
}

async function changeStatus() {
  if (!identity.value) return
  changingStatus.value = true
  error.value = ''
  try {
    identity.value = await api.setIdentityEnabled(identity.value.identity_id, nextEnabled.value)
    confirmOpen.value = false
  } catch (caught) {
    error.value = caught instanceof Error ? caught.message : 'The identity status could not be changed.'
    confirmOpen.value = false
  } finally {
    changingStatus.value = false
  }
}

async function openAccessForm() {
  accessFormOpen.value = true
  accessError.value = ''
  capability.value = 'read'
  scope.value = 'Deployment'
  objectKind.value = ''
  objectType.value = ''
  if (kinds.value.length || objectTypes.value.length) return
  accessOptionsLoading.value = true
  try {
    ;[kinds.value, objectTypes.value] = await Promise.all([api.listKinds(), api.listObjectTypes()])
  } catch (caught) {
    accessError.value = caught instanceof Error ? caught.message : 'Access scopes could not be loaded.'
  } finally {
    accessOptionsLoading.value = false
  }
}

function closeAccessForm() {
  if (grantingAccess.value) return
  accessFormOpen.value = false
  accessError.value = ''
}

async function grantAccess() {
  if (!identity.value || !canGrant.value) return
  grantingAccess.value = true
  accessError.value = ''
  try {
    identity.value = await api.grantIdentityAccess({
      identity_id: identity.value.identity_id,
      capability: capability.value,
      scope: scope.value,
      object_kind: scope.value === 'Object Kind' ? objectKind.value : undefined,
      object_type: scope.value === 'Object Type' ? objectType.value : undefined,
    })
    accessFormOpen.value = false
  } catch (caught) {
    accessError.value = caught instanceof Error ? caught.message : 'Access could not be granted.'
  } finally {
    grantingAccess.value = false
  }
}

async function revokeAccess(grantId: string) {
  if (!identity.value) return
  revokingGrant.value = grantId
  accessError.value = ''
  try {
    identity.value = await api.revokeIdentityAccess(identity.value.identity_id, grantId)
  } catch (caught) {
    accessError.value = caught instanceof Error ? caught.message : 'Access could not be revoked.'
  } finally {
    revokingGrant.value = ''
  }
}

function capabilityLabel(value: api.AccessCapability) {
  return accessLevels.find((level) => level.value === value)?.label ?? value
}

function grantScopeLabel(grant: api.IdentityAccessGrant) {
  if (grant.scope === 'Object Kind') {
    return `Business object type · ${grant.object_kind_label || grant.object_kind}`
  }
  if (grant.scope === 'Object Type') {
    return `Object Type · ${grant.object_type_label || grant.object_type}`
  }
  return 'Entire Ledger'
}

function formatDate(value?: string | null) {
  if (!value) return 'Not recorded'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(date)
}

function sourceLabel(source: api.IdentityRow['source']) {
  return source === 'Frappe' ? 'System directory' : 'Ledger'
}
</script>

<template>
  <section class="identity-detail" aria-labelledby="identity-detail-heading">
    <AdministrationNav />
    <header class="library-activity__head">
      <div class="library-activity__heading">
        <RouterLink :to="{ name: 'library.identities' }" class="library-back">
          <svg viewBox="0 0 20 20" aria-hidden="true"><path d="m12.5 4-6 6 6 6" /></svg>
          Identity &amp; access
        </RouterLink>
        <h1 id="identity-detail-heading">{{ identity?.display_name || 'Identity' }}</h1>
      </div>
      <Chip v-if="identity" :tone="identity.enabled ? 'published' : 'draft'">
        {{ identity.enabled ? 'Active' : 'Inactive' }}
      </Chip>
    </header>

    <div v-if="error" class="library-error" role="alert">
      <span>{{ error }}</span>
      <Btn v-if="!identity" size="sm" @click="loadIdentity">Try again</Btn>
    </div>

    <p v-if="loading" class="library-state" role="status">Loading identity…</p>

    <template v-else-if="identity">
      <Panel>
        <div class="identity-profile__lead">
          <span class="identity-profile__mark" aria-hidden="true">
            {{ identity.display_name.slice(0, 1).toUpperCase() }}
          </span>
          <div>
            <div class="identity-profile__meta">
              <Chip tone="kind">{{ identity.identity_type }}</Chip>
              <span>{{ sourceLabel(identity.source) }}</span>
            </div>
            <p class="identity-profile__identifier mono">{{ identity.identifier }}</p>
          </div>
        </div>
      </Panel>

      <div class="identity-detail__grid">
        <Panel title="Overview">
          <dl class="identity-facts">
            <div>
              <dt>Identity ID</dt>
              <dd><Identifier :value="identity.identity_id" /></dd>
            </div>
            <div v-if="identity.email">
              <dt>Email</dt>
              <dd>{{ identity.email }}</dd>
            </div>
            <div v-if="identity.department">
              <dt>Department</dt>
              <dd>{{ identity.department }}</dd>
            </div>
            <div v-if="identity.purpose" class="identity-facts__wide">
              <dt>Purpose</dt>
              <dd>{{ identity.purpose }}</dd>
            </div>
            <div v-if="identity.accountable_user">
              <dt>Accountable person</dt>
              <dd>{{ identity.accountable_user }}</dd>
            </div>
            <div v-if="identity.owning_team">
              <dt>Owning team</dt>
              <dd>{{ identity.owning_team }}</dd>
            </div>
            <div>
              <dt>Created</dt>
              <dd class="tnum">{{ formatDate(identity.created_at) }}</dd>
            </div>
            <div>
              <dt>Last activity</dt>
              <dd class="tnum">{{ formatDate(identity.last_activity) }}</dd>
            </div>
          </dl>
        </Panel>

        <Panel title="Status">
          <div class="identity-status-card">
            <div>
              <strong>{{ identity.enabled ? 'This identity is active' : 'This identity is inactive' }}</strong>
              <p>
                {{
                  identity.enabled
                    ? 'It is available for access and responsibility assignments.'
                    : 'Its record and previous assignments remain available for audit.'
                }}
              </p>
            </div>
            <Btn
              :variant="identity.enabled ? 'danger' : 'primary'"
              @click="confirmOpen = true"
            >
              {{ identity.enabled ? 'Deactivate' : 'Activate' }}
            </Btn>
          </div>
        </Panel>
      </div>

      <Panel title="Access" note="What this identity can do and where that access applies.">
        <template #actions>
          <Btn v-if="!accessFormOpen" variant="primary" size="sm" @click="openAccessForm">
            Grant access
          </Btn>
        </template>

        <form v-if="accessFormOpen" class="identity-grant-form" @submit.prevent="grantAccess">
          <div class="identity-grant-form__head">
            <div>
              <h3>Grant access</h3>
              <p>Choose the highest action this identity can perform and where it applies.</p>
            </div>
            <button type="button" class="identity-grant-form__close" aria-label="Close access form" @click="closeAccessForm">
              <svg viewBox="0 0 20 20" aria-hidden="true"><path d="m6 6 8 8M14 6l-8 8" /></svg>
            </button>
          </div>

          <fieldset class="identity-grant-form__fieldset">
            <legend>Access level</legend>
            <div class="identity-access-levels">
              <button
                v-for="level in accessLevels"
                :key="level.value"
                type="button"
                class="identity-access-option"
                :class="{ 'identity-access-option--active': capability === level.value }"
                :aria-pressed="capability === level.value"
                @click="capability = level.value"
              >
                <span class="identity-choice__radio" aria-hidden="true" />
                <span>
                  <strong>{{ level.label }}</strong>
                  <small>{{ level.description }}</small>
                </span>
              </button>
            </div>
          </fieldset>

          <fieldset class="identity-grant-form__fieldset">
            <legend>Scope</legend>
            <div class="identity-scope-options">
              <button
                v-for="option in accessScopes"
                :key="option.value"
                type="button"
                class="identity-access-option"
                :class="{ 'identity-access-option--active': scope === option.value }"
                :aria-pressed="scope === option.value"
                @click="scope = option.value"
              >
                <span class="identity-choice__radio" aria-hidden="true" />
                <span>
                  <strong>{{ option.label }}</strong>
                  <small>{{ option.description }}</small>
                </span>
              </button>
            </div>
          </fieldset>

          <label v-if="scope === 'Object Kind'" class="identity-field" for="grant-object-kind">
            <span class="identity-field__label">Business object type</span>
            <ChoiceSelect
              id="grant-object-kind"
              v-model="objectKind"
              :options="kindOptions"
              :disabled="accessOptionsLoading"
              placeholder="Choose an Object Kind"
              :allow-empty="false"
              required
            />
          </label>

          <label v-if="scope === 'Object Type'" class="identity-field" for="grant-object-type">
            <span class="identity-field__label">Object Type</span>
            <LinkedRecordSelect
              id="grant-object-type"
              v-model="objectType"
              target-doctype="BankObjectType"
              label="Object Type"
              placeholder="Search Object Types"
              :static-options="templateOptions"
              :disabled="accessOptionsLoading"
              required
            />
          </label>

          <p v-if="accessOptionsLoading" class="identity-grant-form__state" role="status">
            Loading access scopes…
          </p>
          <p v-if="accessError" class="identity-form__error" role="alert">{{ accessError }}</p>

          <div class="identity-access-preview">
            <span>Access preview</span>
            <strong>{{ accessPreview }}</strong>
          </div>

          <div class="identity-grant-form__actions">
            <Btn variant="ghost" :disabled="grantingAccess" @click="closeAccessForm">Cancel</Btn>
            <Btn type="submit" variant="primary" :loading="grantingAccess" :disabled="!canGrant">
              Grant access
            </Btn>
          </div>
        </form>

        <div v-if="accessError && !accessFormOpen" class="identity-form__error" role="alert">
          {{ accessError }}
        </div>

        <Empty v-if="!identity.capabilities.length" title="No Ledger access">
          This identity has not received any access.
        </Empty>
        <div v-else class="identity-access identity-access--summary">
          <div class="identity-access__block">
            <h3>Highest access level</h3>
            <div class="library-table__chips">
              <Chip v-if="strongestCapability" tone="kind">
                {{ capabilityLabel(strongestCapability) }}
              </Chip>
            </div>
          </div>
          <div class="identity-access__block">
            <h3>Scope</h3>
            <ul>
              <li v-for="scope in identity.scopes" :key="scope">{{ scope }}</li>
            </ul>
          </div>
        </div>

        <section v-if="directGrants.length" class="identity-direct-grants" aria-labelledby="direct-grants-heading">
          <h3 id="direct-grants-heading">Direct grants</h3>
          <ul>
            <li v-for="grant in directGrants" :key="grant.grant_id">
              <div>
                <strong>{{ capabilityLabel(grant.capability) }}</strong>
                <span>{{ grantScopeLabel(grant) }}</span>
              </div>
              <Btn
                variant="ghost"
                size="sm"
                :loading="revokingGrant === grant.grant_id"
                :disabled="Boolean(revokingGrant)"
                @click="revokeAccess(grant.grant_id)"
              >
                Revoke
              </Btn>
            </li>
          </ul>
        </section>
      </Panel>

      <ConfirmDialog
        v-model:open="confirmOpen"
        :title="statusAction"
        :description="
          nextEnabled
            ? `Activate ${identity.display_name}. Its access assignments will remain unchanged.`
            : `Deactivate ${identity.display_name}. Its record and audit history will be retained.`
        "
        :confirm-label="nextEnabled ? 'Activate identity' : 'Deactivate identity'"
        :tone="nextEnabled ? 'primary' : 'danger'"
        :loading="changingStatus"
        @confirm="changeStatus"
      />
    </template>
  </section>
</template>
