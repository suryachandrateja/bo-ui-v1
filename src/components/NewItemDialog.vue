<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import { useRouter } from 'vue-router'

import * as api from '../lib/api'
import { useSession } from '../stores/session'
import Btn from './ui/Btn.vue'
import ChoiceSelect from './ui/ChoiceSelect.vue'

const router = useRouter()
const session = useSession()
const dialog = ref<HTMLDialogElement | null>(null)
const nameInput = ref<HTMLInputElement | null>(null)
const types = ref<api.ObjectTypeRow[]>([])
const selectedType = ref('')
const displayName = ref('')
const contextKind = ref('')
const dialogTitle = ref('New business object')
const loading = ref(false)
const creating = ref(false)
const error = ref('')

const availableTypes = computed(() =>
  types.value
    .filter(
      (type) =>
        type.definition_state === 'Published' &&
        type.generated_doctype &&
        (!contextKind.value || type.object_kind === contextKind.value) &&
        session.can('author', type.object_kind, type.name),
    )
    .sort((a, b) => a.object_kind.localeCompare(b.object_kind) || a.type_name.localeCompare(b.type_name)),
)

const typeOptions = computed(() =>
  availableTypes.value.map((type) => ({
    value: type.name,
    label: type.type_name,
    group: type.object_kind,
  })),
)

async function open(
  context: { objectKind?: string; objectType?: string; title?: string } = {},
) {
  error.value = ''
  displayName.value = ''
  selectedType.value = ''
  contextKind.value = context.objectKind ?? ''
  dialogTitle.value = context.title ?? 'New business object'
  if (!dialog.value?.open) dialog.value?.showModal()
  loading.value = true
  try {
    types.value = await api.listObjectTypes()
    selectedType.value =
      availableTypes.value.find((type) => type.name === context.objectType)?.name ??
      availableTypes.value[0]?.name ??
      ''
    await nextTick()
    nameInput.value?.focus()
  } catch (caught) {
    error.value = caught instanceof Error ? caught.message : 'We could not load Object Types.'
  } finally {
    loading.value = false
  }
}

function close() {
  if (!creating.value) dialog.value?.close()
}

async function create() {
  if (!selectedType.value || !displayName.value.trim()) return
  creating.value = true
  error.value = ''
  try {
    const result = await api.createNamedObject({
      object_type: selectedType.value,
      display_name: displayName.value.trim(),
    })
    dialog.value?.close()
    await router.push({ name: 'object.content', params: { node: result.node } })
  } catch (caught) {
    error.value = caught instanceof Error ? caught.message : 'We could not create this item.'
  } finally {
    creating.value = false
  }
}

defineExpose({ open })
</script>

<template>
  <dialog id="new-item-dialog" ref="dialog" class="create" aria-labelledby="create-title" @cancel.prevent="close">
    <form class="create__card" @submit.prevent="create">
      <header class="create__head">
        <div>
          <p class="eyebrow">Create</p>
          <h2 id="create-title">{{ dialogTitle }}</h2>
        </div>
        <button type="button" class="create__close" aria-label="Close" @click="close">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="m6 6 12 12M18 6 6 18" />
          </svg>
        </button>
      </header>

      <div class="create__body">
        <p v-if="error" class="create__error" role="alert">{{ error }}</p>
        <p v-if="loading" class="create__loading" role="status">Loading Object Types…</p>

        <template v-else>
          <div class="create__field">
            <label for="new-item-template">Object Type</label>
            <ChoiceSelect
              id="new-item-template"
              v-model="selectedType"
              :options="typeOptions"
              :placeholder="availableTypes.length ? 'Select an Object Type' : 'No published Object Types available'"
              :disabled="!availableTypes.length"
              :allow-empty="false"
              portal-target="#new-item-dialog"
              required
            />
          </div>

          <label>
            <span>Name</span>
            <input
              ref="nameInput"
              v-model="displayName"
              type="text"
              autofocus
              autocomplete="off"
              placeholder="Enter a recognizable name"
              required
            />
          </label>
        </template>
      </div>

      <footer class="create__actions">
        <Btn variant="ghost" :disabled="creating" @click="close">Cancel</Btn>
        <Btn
          type="submit"
          variant="primary"
          :loading="creating"
          :disabled="loading || !availableTypes.length || !displayName.trim()"
        >
          Create item
        </Btn>
      </footer>
    </form>
  </dialog>
</template>

<style scoped>
.create {
  width: min(520px, calc(100vw - 32px));
  padding: 0;
  border: 0;
  border-radius: 14px;
  background: transparent;
  color: var(--ink);
  box-shadow: var(--shadow-lg);
}

.create::backdrop {
  background: rgba(10, 22, 28, 0.52);
  backdrop-filter: blur(3px);
}

.create__card {
  background: var(--surface);
  border: 1px solid var(--rule);
  border-radius: 14px;
  overflow: hidden;
}

.create__head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 20px;
  padding: 24px 24px 20px;
  border-bottom: 1px solid var(--rule);
}

.create__head h2 {
  margin-top: 5px;
  font-size: 20px;
}

.create__close {
  display: grid;
  flex: none;
  place-items: center;
  width: 36px;
  height: 36px;
  padding: 0;
  border: 0;
  border-radius: 50%;
  background: transparent;
  color: var(--ink-soft);
}

.create__close:hover {
  background: var(--surface-hover);
  color: var(--ink);
}

.create__close svg {
  width: 18px;
  fill: none;
  stroke: currentColor;
  stroke-linecap: round;
  stroke-width: 1.8;
}

.create__body {
  display: flex;
  flex-direction: column;
  gap: 16px;
  padding: 22px 24px;
}

.create__body > label,
.create__field {
  display: flex;
  flex-direction: column;
  gap: 6px;
  font-size: 13px;
  font-weight: 600;
}

.create__body input {
  width: 100%;
  min-height: 42px;
  padding: 9px 11px;
  border: 1px solid var(--rule-strong);
  border-radius: var(--radius);
  background: var(--ground);
}

.create__error,
.create__loading {
  padding: 10px 12px;
  border-radius: var(--radius);
  font-size: 12.5px;
}

.create__error {
  border: 1px solid var(--block-rule);
  background: var(--block-wash);
  color: var(--block);
}

.create__loading {
  background: var(--surface-sunk);
  color: var(--ink-soft);
}

.create__actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  padding: 16px 24px;
  border-top: 1px solid var(--rule);
  background: var(--surface-sunk);
}

@media (max-width: 520px) {
  .create__head,
  .create__body,
  .create__actions {
    padding-inline: 18px;
  }
}
</style>
