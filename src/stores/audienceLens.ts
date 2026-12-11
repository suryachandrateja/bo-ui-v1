import { defineStore } from 'pinia'
import { computed, ref } from 'vue'

import * as api from '../lib/api'

export const ENTIRE_BANK_LENS_ID = '__entire_bank__'

const STORAGE_KEY = 'ledger-audience-lens'

export type AudienceLens = {
  id: string
  label: string
  description: string
  audiences: api.AudienceReference[]
  matchMode: api.LensMatchMode
  enabled: boolean
  displayOrder: number
}

const entireBankLens: AudienceLens = {
  id: ENTIRE_BANK_LENS_ID,
  label: 'Entire bank',
  description: 'All configured Object Kinds and business objects.',
  audiences: [],
  matchMode: 'ANY',
  enabled: true,
  displayOrder: -1,
}

/**
 * A lens changes how the landscape is grouped and filtered. It is deliberately
 * separate from access control: server capabilities remain the authorization
 * boundary, and direct links are never hidden by a presentation preference.
 */
export const useAudienceLens = defineStore('audience-lens', () => {
  const lenses = ref<AudienceLens[]>([entireBankLens])
  const selectedId = ref(ENTIRE_BANK_LENS_ID)
  const loading = ref(false)
  const loaded = ref(false)
  const loadedFor = ref('')
  const backendAvailable = ref(true)
  let loadRequest = 0

  const activeLens = computed(
    () => lenses.value.find((lens) => lens.id === selectedId.value) ?? entireBankLens,
  )

  async function load(user: string, force = false) {
    const audienceUser = user || 'Guest'
    if (!force && loaded.value && loadedFor.value === audienceUser) return
    if (loading.value && loadedFor.value === audienceUser) return

    const request = ++loadRequest
    loadedFor.value = audienceUser
    loaded.value = false
    loading.value = true
    lenses.value = [entireBankLens]
    selectedId.value = readStoredSelection(audienceUser)

    try {
      let rows: api.AudienceLensRow[]
      try {
        rows = await api.listAudienceLenses()
        backendAvailable.value = true
      } catch {
        rows = await api.listLegacyAudienceLenses()
        backendAvailable.value = false
      }
      if (request !== loadRequest) return
      const configured = rows
        .filter((row) => row.enabled !== false && row.enabled !== 0)
        .sort(
          (left, right) =>
            (left.display_order ?? Number.MAX_SAFE_INTEGER) -
              (right.display_order ?? Number.MAX_SAFE_INTEGER) ||
            lensLabel(left).localeCompare(lensLabel(right)),
        )
        .map(normalizeLens)
        .filter((lens): lens is AudienceLens => lens !== null)

      lenses.value = [entireBankLens, ...configured]
    } catch {
      if (request !== loadRequest) return
      // The lens API is additive. Older deployments should still get a fully
      // usable, unfiltered landscape without surfacing a false failure state.
      lenses.value = [entireBankLens]
      backendAvailable.value = false
    } finally {
      if (request !== loadRequest) return
      if (!lenses.value.some((lens) => lens.id === selectedId.value)) {
        selectedId.value = ENTIRE_BANK_LENS_ID
        persistSelection(ENTIRE_BANK_LENS_ID, audienceUser)
      }
      loaded.value = true
      loading.value = false
    }
  }

  function select(id: string) {
    if (!lenses.value.some((lens) => lens.id === id)) return
    selectedId.value = id
    persistSelection(id, loadedFor.value || 'Guest')
  }

  function reset() {
    loadRequest += 1
    lenses.value = [entireBankLens]
    selectedId.value = ENTIRE_BANK_LENS_ID
    loading.value = false
    loaded.value = false
    loadedFor.value = ''
    backendAvailable.value = true
  }

  return {
    lenses,
    selectedId,
    activeLens,
    loading,
    loaded,
    backendAvailable,
    load,
    select,
    reset,
  }
})

function lensLabel(row: api.AudienceLensRow) {
  return row.label || row.lens_name || row.name
}

function normalizeLens(row: api.AudienceLensRow): AudienceLens | null {
  if (!row.name || row.name === ENTIRE_BANK_LENS_ID) return null
  return {
    id: row.name,
    label: lensLabel(row),
    description: row.description?.trim() || `A configured view of ${lensLabel(row)}.`,
    audiences: normalizeAudiences(row),
    matchMode: row.match_mode === 'ALL' ? 'ALL' : 'ANY',
    enabled: row.enabled !== false && row.enabled !== 0,
    displayOrder: row.display_order ?? Number.MAX_SAFE_INTEGER,
  }
}

function normalizeAudiences(row: api.AudienceLensRow): api.AudienceReference[] {
  if (Array.isArray(row.audiences)) {
    return row.audiences
      .filter((audience) => Boolean(audience?.name))
      .map((audience) => ({ name: audience.name, label: audience.label || audience.name }))
  }
  if (row.audience) {
    return [{ name: row.audience, label: row.label || row.audience }]
  }
  return []
}

function readStoredSelection(user: string) {
  try {
    return localStorage.getItem(storageKey(user)) || ENTIRE_BANK_LENS_ID
  } catch {
    return ENTIRE_BANK_LENS_ID
  }
}

function persistSelection(id: string, user: string) {
  try {
    localStorage.setItem(storageKey(user), id)
  } catch {
    // Storage is a convenience; the in-memory selection remains functional.
  }
}

function storageKey(user: string) {
  return `${STORAGE_KEY}:${user}`
}
