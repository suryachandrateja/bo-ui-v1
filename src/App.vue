<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import FrappeInput from 'frappe-ui-source/components/Input.vue'
import OfferTypeWorkspace from './components/OfferTypeWorkspace.vue'
import UiButton from './components/UiButton.vue'
import {
  createOffer,
  createProduct,
  createProgram,
  getLoggedInUser,
  getObjectMetadata,
  listObjectTypes,
  listOffers,
  listProducts,
  listPrograms,
  login,
  logout,
  saveObjectMetadata,
  type BankObjectType,
  type BankObjectTypeField,
  type BankObjectTypeGroup,
  type BankOffer,
  type BankProduct,
  type BankProgram,
  type ObjectKind,
  type ObjectMetadata,
  type ObjectMetadataValue,
} from './api/frappe'

type WorkspaceKey = 'offers' | 'products' | 'programs'
type WorkflowStep = 'Define' | 'Check' | 'Approve' | 'Deploy'
type AuthenticationStatus = 'checking' | 'guest' | 'authenticated'
type Screen = 'overview' | 'collection' | 'editor' | 'create' | 'offer-types'
type StatusFilter = 'all' | 'draft' | 'review' | 'published'

type ListRow = {
  id: string
  workspace: WorkspaceKey
  code: string
  name: string
  typeId: string
  type: string
  status: string
  version: number
  updated: string
  context: string
  signal: string
  operationalFields: [string, string][]
}

type CreateDraft = {
  code: string
  objectType: string
}

const username = ref('')
const password = ref('')
const sessionUser = ref('Guest')
const authenticationStatus = ref<AuthenticationStatus>('checking')
const currentScreen = ref<Screen>('overview')
const createReturnScreen = ref<Exclude<Screen, 'create'>>('overview')
const activeWorkspace = ref<WorkspaceKey>('offers')
const selectedObjectId = ref('')
const query = ref('')
const statusFilter = ref<StatusFilter>('all')
const isLoading = ref(false)
const isAuthenticating = ref(false)
const isCreating = ref(false)
const isMetadataLoading = ref(false)
const isSavingMetadata = ref(false)
const error = ref('')
const sessionError = ref('')
const formError = ref('')
const metadataLoadError = ref('')
const metadataSaveError = ref('')
const metadataInvalidFieldId = ref('')
const statusMessage = ref('')
const offers = ref<BankOffer[]>([])
const products = ref<BankProduct[]>([])
const programs = ref<BankProgram[]>([])
const objectTypes = ref<BankObjectType[]>([])
const objectMetadata = ref<ObjectMetadata | null>(null)
const metadataDraft = ref<ObjectMetadataValue[]>([])
const metadataRowKeys = ref<Record<string, number[]>>({})
const isMetadataDirty = ref(false)
const showCreatePanel = ref(false)
const showSessionPanel = ref(false)
const offerTypeCount = ref(0)
const offerTypeWorkspaceRef = ref<{ refresh: (quiet?: boolean) => Promise<void> } | null>(null)
const sessionErrorRef = ref<HTMLElement | null>(null)
const createPanelRef = ref<HTMLElement | null>(null)
const formErrorRef = ref<HTMLElement | null>(null)
const metadataErrorRef = ref<HTMLElement | null>(null)
const detailHeadingRef = ref<HTMLElement | null>(null)
let createTriggerElement: HTMLElement | null = null
let metadataRequestId = 0

const createDraft = ref<CreateDraft>({ code: '', objectType: '' })

const workspaces = [
  { key: 'offers' as const, kind: 'Offer' as const, label: 'Offers', icon: 'lucide-tags', createLabel: 'Create Offer' },
  { key: 'products' as const, kind: 'Product' as const, label: 'Products', icon: 'lucide-package', createLabel: 'Create Product' },
  { key: 'programs' as const, kind: 'Program' as const, label: 'Programs', icon: 'lucide-folder-kanban', createLabel: 'Create Program' },
]

const workflowSteps: WorkflowStep[] = ['Define', 'Check', 'Approve', 'Deploy']
const currentWorkspace = computed(() => workspaces.find((item) => item.key === activeWorkspace.value)!)
const currentObjectKind = computed<ObjectKind>(() => currentWorkspace.value.kind)
const singularLabel = computed(() => currentObjectKind.value)
const workspaceObjectTypes = computed(() =>
  objectTypes.value.filter((objectType) => objectType.object_kind === currentObjectKind.value),
)
const selectedCreateType = computed(() =>
  workspaceObjectTypes.value.find((objectType) => objectType.name === createDraft.value.objectType),
)

function displayObjectType(typeId: string) {
  const objectType = objectTypes.value.find((candidate) => candidate.name === typeId)
  return objectType?.type_name || objectType?.type_code || typeId || 'Unassigned type'
}

const offerRows = computed<ListRow[]>(() =>
  offers.value.map((offer) => ({
    id: offer.name,
    workspace: 'offers',
    code: offer.offer_code || offer.name,
    name: offer.offer_name || offer.offer_code || offer.name,
    typeId: offer.object_type,
    type: displayObjectType(offer.object_type),
    status: offer.status || 'Draft',
    version: offer.object_version || 1,
    updated: formatDate(offer.modified),
    context: offer.audience_segment || 'Not set',
    signal: offer.product || 'No product linked',
    operationalFields: [
      ['Linked product', offer.product || 'Not set'],
      ['Audience segment', offer.audience_segment || 'Not set'],
      ['Headline', offer.headline || 'Not set'],
      ['Schedule', formatDateRange(offer.start_date, offer.end_date)],
    ],
  })),
)

const productRows = computed<ListRow[]>(() =>
  products.value.map((product) => ({
    id: product.name,
    workspace: 'products',
    code: product.product_code || product.name,
    name: product.product_name || product.product_code || product.name,
    typeId: product.object_type,
    type: displayObjectType(product.object_type),
    status: product.status || 'Draft',
    version: product.object_version || 1,
    updated: formatDate(product.modified),
    context: product.integration_key || 'Not set',
    signal: `${product.rates?.length ?? 0} rate${product.rates?.length === 1 ? '' : 's'}`,
    operationalFields: [
      ['Integration key', product.integration_key || 'Not set'],
      ['Rates', `${product.rates?.length ?? 0} configured`],
      ['Effective dates', formatDateRange(product.effective_from, product.effective_to)],
      ['Description', product.description || 'Not set'],
    ],
  })),
)

const programRows = computed<ListRow[]>(() =>
  programs.value.map((program) => ({
    id: program.name,
    workspace: 'programs',
    code: program.program_code || program.name,
    name: program.program_name || program.program_code || program.name,
    typeId: program.object_type,
    type: displayObjectType(program.object_type),
    status: program.status || 'Draft',
    version: program.object_version || 1,
    updated: formatDate(program.modified),
    context: program.program_owner || 'Not set',
    signal: program.program_type || 'Not set',
    operationalFields: [
      ['Program type', program.program_type || 'Not set'],
      ['Program owner', program.program_owner || 'Not set'],
      ['Description', program.description || 'Not set'],
    ],
  })),
)

const workspaceRows = computed(() =>
  activeWorkspace.value === 'offers'
    ? offerRows.value
    : activeWorkspace.value === 'products'
      ? productRows.value
      : programRows.value,
)

const rows = computed(() => {
  const term = query.value.trim().toLowerCase()
  return workspaceRows.value.filter((row) => {
    const matchesQuery = !term || [row.code, row.name, row.type, row.status, row.context, row.signal]
      .some((field) => field.toLowerCase().includes(term))
    const bucket = statusClass(row.status)
    const matchesStatus = statusFilter.value === 'all'
      || (statusFilter.value === 'review' && (bucket === 'in-review' || bucket === 'approved'))
      || (statusFilter.value === 'published' && bucket === 'published')
      || (statusFilter.value === 'draft' && bucket === 'draft')
    return matchesQuery && matchesStatus
  })
})

const selectedRow = computed(() => {
  return workspaceRows.value.find((row) => row.id === selectedObjectId.value)
})

const allRows = computed(() => [...offerRows.value, ...productRows.value, ...programRows.value])
const attentionRows = computed(() => allRows.value
  .filter((row) => !['published'].includes(statusClass(row.status)))
  .sort((left, right) => {
    const priority = (row: ListRow) => statusClass(row.status) === 'in-review' ? 0 : statusClass(row.status) === 'approved' ? 1 : 2
    return priority(left) - priority(right)
  })
  .slice(0, 8))

const overviewMetrics = computed(() => [
  { label: 'Needs review', value: allRows.value.filter((row) => statusClass(row.status) === 'in-review').length, tone: 'review' },
  { label: 'Drafts in progress', value: allRows.value.filter((row) => statusClass(row.status) === 'draft').length, tone: 'draft' },
  { label: 'Published', value: allRows.value.filter((row) => statusClass(row.status) === 'published').length, tone: 'published' },
])

const statusFilters: { key: StatusFilter; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'draft', label: 'Draft' },
  { key: 'review', label: 'In review' },
  { key: 'published', label: 'Published' },
]

const activeWorkflowIndex = computed(() => {
  const status = selectedRow.value?.status.toLowerCase() ?? ''
  if (status.includes('publish') || status.includes('deploy')) return 3
  if (status.includes('approve')) return 2
  if (status.includes('review') || status.includes('check')) return 1
  return 0
})

const detailGroups = computed(() => {
  const row = selectedRow.value
  if (!row) return []
  return [
    {
      title: `${singularLabel.value} definition`,
      fields: [
        ['Code', row.code],
        ['Name', row.name],
        ['Object type', row.type],
        ['Status', row.status],
        ['Version', String(row.version)],
        ['Last updated', row.updated],
      ] as [string, string][],
    },
    { title: 'Operational context', fields: row.operationalFields },
  ]
})

function canLeaveEditor() {
  return currentScreen.value !== 'editor'
    || !isMetadataDirty.value
    || window.confirm('Discard the unsaved changes to this configuration?')
}

function goToOverview() {
  if (!canLeaveEditor()) return
  currentScreen.value = 'overview'
  selectedObjectId.value = ''
  void closeCreatePanel(false, false)
}

function selectWorkspace(key: WorkspaceKey) {
  if (!canLeaveEditor()) return
  activeWorkspace.value = key
  currentScreen.value = 'collection'
  selectedObjectId.value = ''
  query.value = ''
  statusFilter.value = 'all'
  void closeCreatePanel(false, false)
}

function openOfferTypes() {
  if (!canLeaveEditor()) return
  currentScreen.value = 'offer-types'
  selectedObjectId.value = ''
  query.value = ''
  void closeCreatePanel(false, false)
}

async function refreshVisibleWorkspace() {
  if (currentScreen.value === 'offer-types') {
    await offerTypeWorkspaceRef.value?.refresh()
    return
  }
  await refresh()
}

function selectRow(row: ListRow) {
  if (!canLeaveEditor()) return
  if (row.workspace !== activeWorkspace.value) {
    query.value = ''
    statusFilter.value = 'all'
  }
  activeWorkspace.value = row.workspace
  selectedObjectId.value = row.id
  currentScreen.value = 'editor'
  void nextTick(() => detailHeadingRef.value?.focus())
}

async function openCreatePanel(workspace = activeWorkspace.value) {
  if (!canLeaveEditor()) return
  if (currentScreen.value !== 'create') {
    createReturnScreen.value = currentScreen.value === 'editor' ? 'collection' : currentScreen.value
  }
  activeWorkspace.value = workspace
  createTriggerElement = document.activeElement instanceof HTMLElement ? document.activeElement : null
  const objectType = workspaceObjectTypes.value[0]
  const fallbackPrefix = currentObjectKind.value.slice(0, 3).toUpperCase()
  const prefix = objectType?.default_code_prefix || fallbackPrefix
  createDraft.value = {
    code: `${prefix}-NEW-${workspaceRows.value.length + 1}`,
    objectType: objectType?.name ?? '',
  }
  formError.value = ''
  showCreatePanel.value = true
  currentScreen.value = 'create'
  await nextTick()
  createPanelRef.value?.querySelector<HTMLElement>('select, input')?.focus()
}

async function closeCreatePanel(restoreFocus = true, changeScreen = true) {
  showCreatePanel.value = false
  formError.value = ''
  if (changeScreen && currentScreen.value === 'create') currentScreen.value = createReturnScreen.value
  await nextTick()
  if (restoreFocus) createTriggerElement?.focus()
}

async function createCurrent() {
  const code = createDraft.value.code.trim()
  const objectType = createDraft.value.objectType
  const duplicateCode = workspaceRows.value.some((row) => row.code.toLowerCase() === code.toLowerCase())

  if (!objectType || !code || duplicateCode) {
    formError.value = duplicateCode
      ? `The code ${code} is already in use for a ${singularLabel.value.toLowerCase()}. Enter a unique code.`
      : `Choose a ${singularLabel.value.toLowerCase()} type and enter a code.`
    await nextTick()
    formErrorRef.value?.focus()
    return
  }

  isCreating.value = true
  formError.value = ''
  error.value = ''
  try {
    const input = { object_type: objectType, code }
    const created = activeWorkspace.value === 'offers'
      ? await createOffer(input)
      : activeWorkspace.value === 'products'
        ? await createProduct(input)
        : await createProgram(input)

    selectedObjectId.value = created.name
    query.value = ''
    try {
      await loadWorkspaceObjects(activeWorkspace.value)
    } catch (err) {
      error.value = actionableError(
        err,
        `${singularLabel.value} ${created.code} was created, but the updated list could not be loaded.`,
      )
    }
    showCreatePanel.value = false
    currentScreen.value = 'editor'
    formError.value = ''
    statusMessage.value = `${singularLabel.value} ${created.code} was created in Bench as ${created.status}.`
    await nextTick()
    detailHeadingRef.value?.focus()
  } catch (err) {
    formError.value = actionableError(err, `Unable to create this ${singularLabel.value.toLowerCase()}.`)
    await nextTick()
    formErrorRef.value?.focus()
  } finally {
    isCreating.value = false
  }
}

function actionableError(err: unknown, fallback: string) {
  const detail = err instanceof Error ? err.message : ''
  if (/Failed to fetch|NetworkError|Load failed/i.test(detail)) {
    return `${fallback} The Frappe site could not be reached. Confirm Bench is running, then retry.`
  }
  if (/HTTP 404/i.test(detail)) {
    return `${fallback} The Banking Dashboard API or DocTypes are not available on this Frappe site. Install or migrate the app, then retry.`
  }
  if (/permission|not permitted|HTTP 403/i.test(detail)) {
    return `${fallback} Sign in with a System Manager account that can access Banking Dashboard records.`
  }
  return detail || fallback
}

async function loadWorkspaceObjects(workspace: WorkspaceKey) {
  if (workspace === 'offers') offers.value = await listOffers()
  else if (workspace === 'products') products.value = await listProducts()
  else programs.value = await listPrograms()
}

async function refresh() {
  isLoading.value = true
  error.value = ''
  const [productsResult, offersResult, programsResult, offerTypesResult, productTypesResult, programTypesResult] = await Promise.allSettled([
      listProducts(),
      listOffers(),
      listPrograms(),
      listObjectTypes('Offer'),
      listObjectTypes('Product'),
      listObjectTypes('Program'),
  ])

  try {
    if (productsResult.status === 'fulfilled') products.value = productsResult.value
    if (offersResult.status === 'fulfilled') offers.value = offersResult.value
    if (programsResult.status === 'fulfilled') programs.value = programsResult.value

    const preservedTypes = objectTypes.value
    objectTypes.value = [
      ...(offerTypesResult.status === 'fulfilled' ? offerTypesResult.value : preservedTypes.filter((type) => type.object_kind === 'Offer')),
      ...(productTypesResult.status === 'fulfilled' ? productTypesResult.value : preservedTypes.filter((type) => type.object_kind === 'Product')),
      ...(programTypesResult.status === 'fulfilled' ? programTypesResult.value : preservedTypes.filter((type) => type.object_kind === 'Program')),
    ]

    const failures: { label: string; reason: unknown }[] = []
    for (const [label, result] of [
      ['products', productsResult],
      ['offers', offersResult],
      ['programs', programsResult],
      ['offer types', offerTypesResult],
      ['product types', productTypesResult],
      ['program types', programTypesResult],
    ] as const) {
      if (result.status === 'rejected') failures.push({ label, reason: result.reason })
    }

    if (failures.length) {
      const unavailable = failures.map(({ label }) => label).join(', ')
      const availability = failures.length === 6
        ? 'No library data could be loaded.'
        : 'Available libraries are still usable.'
      error.value = `${availability} Could not load: ${unavailable}. ${actionableError(failures[0].reason, 'Retry after checking the Frappe configuration.')}`
      statusMessage.value = `Workspace refreshed with unavailable data: ${unavailable}.`
      return
    }
    statusMessage.value = 'Workspace data refreshed from Bench.'
  } finally {
    isLoading.value = false
  }
}

async function initializeSession() {
  isAuthenticating.value = true
  sessionError.value = ''
  try {
    const currentUser = await getLoggedInUser()
    if (!currentUser || currentUser === 'Guest') {
      authenticationStatus.value = 'guest'
      sessionUser.value = 'Guest'
      statusMessage.value = 'Sign in to load the Banking Dashboard workspace.'
      return
    }

    authenticationStatus.value = 'authenticated'
    sessionUser.value = currentUser
    await refresh()
    statusMessage.value = `Signed in as ${sessionUser.value}.`
  } catch (err) {
    authenticationStatus.value = 'guest'
    sessionUser.value = 'Guest'
    const detail = err instanceof Error ? err.message : ''
    if (/not whitelisted|not permitted|permission/i.test(detail)) {
      statusMessage.value = 'Sign in to load the Banking Dashboard workspace.'
    } else {
      sessionError.value = actionableError(err, 'Unable to check the current Frappe session.')
    }
  } finally {
    isAuthenticating.value = false
  }
}

async function signIn() {
  isAuthenticating.value = true
  sessionError.value = ''
  try {
    const response = await login(username.value.trim(), password.value)
    sessionUser.value = response.full_name || username.value.trim()
    authenticationStatus.value = 'authenticated'
    password.value = ''
    await refresh()
    statusMessage.value = `Signed in as ${sessionUser.value}.`
  } catch (err) {
    sessionError.value = actionableError(err, 'Sign-in failed. Check the user and password, then try again.')
    sessionUser.value = 'Guest'
    authenticationStatus.value = 'guest'
    await nextTick()
    sessionErrorRef.value?.focus()
  } finally {
    isAuthenticating.value = false
  }
}

async function signOut() {
  if (!canLeaveEditor()) return
  isAuthenticating.value = true
  sessionError.value = ''
  try {
    await logout()
    sessionUser.value = 'Guest'
    authenticationStatus.value = 'guest'
    offers.value = []
    products.value = []
    programs.value = []
    objectTypes.value = []
    objectMetadata.value = null
    metadataDraft.value = []
    currentScreen.value = 'overview'
    statusMessage.value = 'Signed out. Sign in to load Bench data.'
  } catch (err) {
    sessionError.value = actionableError(err, 'Sign-out failed.')
    await nextTick()
    sessionErrorRef.value?.focus()
  } finally {
    isAuthenticating.value = false
  }
}

function discardMetadataChanges() {
  if (!objectMetadata.value) return
  applyLoadedMetadata(objectMetadata.value)
  statusMessage.value = `Unsaved changes to ${selectedRow.value?.code ?? 'this configuration'} were discarded.`
}

async function loadSelectedMetadata() {
  const row = selectedRow.value
  const requestId = ++metadataRequestId
  metadataLoadError.value = ''
  metadataSaveError.value = ''
  metadataInvalidFieldId.value = ''
  isMetadataDirty.value = false

  if (!row) {
    objectMetadata.value = null
    metadataDraft.value = []
    metadataRowKeys.value = {}
    return
  }

  if (!row.typeId) {
    objectMetadata.value = null
    metadataDraft.value = []
    metadataRowKeys.value = {}
    metadataLoadError.value = `${row.code} does not have a Bank Object Type. Assign or migrate the record in Bench before editing configured metadata.`
    return
  }

  isMetadataLoading.value = true
  objectMetadata.value = null
  try {
    const loaded = await getObjectMetadata(currentObjectKind.value, row.id)
    if (requestId !== metadataRequestId) return
    applyLoadedMetadata(loaded)
  } catch (err) {
    if (requestId !== metadataRequestId) return
    metadataLoadError.value = actionableError(err, 'Unable to load configured metadata for this object.')
  } finally {
    if (requestId === metadataRequestId) isMetadataLoading.value = false
  }
}

function applyLoadedMetadata(loaded: ObjectMetadata) {
  objectMetadata.value = loaded
  metadataDraft.value = (loaded.values ?? []).map((item) => ({
    ...item,
    value: normalizeDraftValue(item.value, item.data_type),
  }))
  const rowsByGroup: Record<string, number[]> = {}
  for (const group of loaded.groups) {
    const key = groupKey(group)
    const populatedRows = metadataDraft.value
      .filter((item) => item.group_key === key)
      .map((item) => item.row_key)
    const uniqueRows = [...new Set(populatedRows)].sort((a, b) => a - b)
    rowsByGroup[key] = group.repeatable ? uniqueRows : [1]
  }
  metadataRowKeys.value = rowsByGroup
  isMetadataDirty.value = false
}

function normalizeDraftValue(value: unknown, dataType: string) {
  if (dataType === 'JSON' && value != null && typeof value !== 'string') return JSON.stringify(value, null, 2)
  if (dataType === 'Datetime' && typeof value === 'string') return value.replace(' ', 'T').slice(0, 16)
  return value ?? (dataType === 'Check' ? false : '')
}

function groupKey(group: BankObjectTypeGroup) {
  return group.database_name || group.name
}

function fieldId(group: BankObjectTypeGroup, rowKey: number, field: BankObjectTypeField) {
  return `metadata-${groupKey(group)}-${rowKey}-${field.field_key}`.replace(/[^a-zA-Z0-9_-]/g, '-')
}

function groupRows(group: BankObjectTypeGroup) {
  return metadataRowKeys.value[groupKey(group)] ?? (group.repeatable ? [] : [1])
}

function metadataValue(group: BankObjectTypeGroup, rowKey: number, field: BankObjectTypeField) {
  return metadataDraft.value.find(
    (item) => item.group_key === groupKey(group) && item.row_key === rowKey && item.field_key === field.field_key,
  )?.value ?? (field.data_type === 'Check' ? false : '')
}

function updateMetadataValue(group: BankObjectTypeGroup, rowKey: number, field: BankObjectTypeField, event: Event) {
  const target = event.target as HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement
  let value: unknown = target.value
  if (field.data_type === 'Check' && target instanceof HTMLInputElement) value = target.checked
  else if (['Int', 'Float', 'Currency'].includes(field.data_type || '')) value = target.value === '' ? '' : Number(target.value)

  const key = groupKey(group)
  const existing = metadataDraft.value.find(
    (item) => item.group_key === key && item.row_key === rowKey && item.field_key === field.field_key,
  )
  if (existing) existing.value = value
  else {
    metadataDraft.value.push({
      group_key: key,
      row_key: rowKey,
      field_key: field.field_key,
      data_type: field.data_type || 'Data',
      value,
    })
  }
  isMetadataDirty.value = true
  metadataSaveError.value = ''
  metadataInvalidFieldId.value = ''
}

function addMetadataRow(group: BankObjectTypeGroup) {
  const key = groupKey(group)
  const rows = metadataRowKeys.value[key] ?? []
  const nextRow = rows.length ? Math.max(...rows) + 1 : 1
  metadataRowKeys.value = { ...metadataRowKeys.value, [key]: [...rows, nextRow] }
  isMetadataDirty.value = true
}

function removeMetadataRow(group: BankObjectTypeGroup, rowKey: number) {
  const key = groupKey(group)
  metadataRowKeys.value = {
    ...metadataRowKeys.value,
    [key]: (metadataRowKeys.value[key] ?? []).filter((candidate) => candidate !== rowKey),
  }
  metadataDraft.value = metadataDraft.value.filter(
    (item) => !(item.group_key === key && item.row_key === rowKey),
  )
  isMetadataDirty.value = true
}

function selectOptions(field: BankObjectTypeField) {
  if (Array.isArray(field.options)) return field.options
  if (!field.options) return []
  return field.options.split(/\r?\n|,/).map((option) => option.trim()).filter(Boolean)
}

function inputType(field: BankObjectTypeField) {
  if (field.data_type === 'Date') return 'date'
  if (field.data_type === 'Datetime') return 'datetime-local'
  if (['Int', 'Float', 'Currency'].includes(field.data_type || '')) return 'number'
  return 'text'
}

function isTextArea(field: BankObjectTypeField) {
  return ['Small Text', 'Long Text', 'JSON'].includes(field.data_type || '')
}

async function saveMetadata() {
  const row = selectedRow.value
  if (!row || !objectMetadata.value) return

  metadataSaveError.value = ''
  metadataInvalidFieldId.value = ''
  const activeRows = metadataRowKeys.value
  const values = metadataDraft.value
    .filter((item) => activeRows[item.group_key]?.includes(item.row_key))
    .map((item) => ({ ...item }))

  for (const value of values) {
    if (value.data_type !== 'JSON' || value.value === '') continue
    try {
      if (typeof value.value === 'string') value.value = JSON.parse(value.value)
    } catch {
      const group = objectMetadata.value.groups.find((candidate) => groupKey(candidate) === value.group_key)
      const field = group?.fields.find((candidate) => candidate.field_key === value.field_key)
      metadataInvalidFieldId.value = group && field ? fieldId(group, value.row_key, field) : ''
      metadataSaveError.value = `${field?.label || value.field_key} must contain valid JSON before it can be saved.`
      await nextTick()
      metadataErrorRef.value?.focus()
      return
    }
  }

  isSavingMetadata.value = true
  try {
    const saved = await saveObjectMetadata(currentObjectKind.value, row.id, values)
    applyLoadedMetadata(saved)
    statusMessage.value = `Configured metadata for ${row.code} was saved to Bench.`
  } catch (err) {
    metadataSaveError.value = actionableError(err, 'Unable to save configured metadata.')
    await nextTick()
    metadataErrorRef.value?.focus()
  } finally {
    isSavingMetadata.value = false
  }
}

function statusClass(status: string) {
  const value = status.toLowerCase()
  if (value.includes('publish') || value.includes('deploy')) return 'published'
  if (value.includes('review') || value.includes('check')) return 'in-review'
  if (value.includes('approve')) return 'approved'
  return 'draft'
}

function formatDate(value?: string) {
  if (!value) return 'Not set'
  const normalized = /^\d{4}-\d{2}-\d{2}$/.test(value) ? `${value}T12:00:00` : value.replace(' ', 'T')
  const parsed = new Date(normalized)
  if (Number.isNaN(parsed.getTime())) return value
  return new Intl.DateTimeFormat('en-US', { month: 'short', day: '2-digit', year: 'numeric' }).format(parsed)
}

function formatDateRange(start?: string, end?: string) {
  if (!start && !end) return 'Not set'
  return `${formatDate(start)} – ${formatDate(end)}`
}

watch(
  () => [currentObjectKind.value, selectedRow.value?.id] as const,
  () => { void loadSelectedMetadata() },
  { immediate: true },
)

onMounted(() => {
  showSessionPanel.value = false
  void initializeSession()
})
</script>

<template>
  <a class="skip-link" href="#main-content">Skip to main content</a>
  <p class="sr-status" aria-live="polite">{{ statusMessage }}</p>

  <div v-if="authenticationStatus !== 'authenticated'" class="entry-shell">
    <header class="entry-brand" aria-label="Banking Control Plane">
      <span class="brand-mark" aria-hidden="true">BC</span>
      <div><strong>Banking Control Plane</strong><span>Configuration operations</span></div>
    </header>

    <main id="main-content" class="entry-main" tabindex="-1">
      <section v-if="authenticationStatus === 'checking'" class="entry-card entry-card--checking" aria-labelledby="session-check-title">
        <span class="metadata-spinner" aria-hidden="true" />
        <div>
          <p class="eyebrow">Secure workspace</p>
          <h1 id="session-check-title">Opening your workspace</h1>
          <p>Checking for an active Frappe session.</p>
        </div>
      </section>

      <section v-else class="entry-layout" aria-labelledby="sign-in-title">
        <div class="entry-intro">
          <p class="eyebrow">Bank configuration, without the desk complexity</p>
          <h1 id="sign-in-title">Make every change with context and confidence.</h1>
          <p>Configure offers, products, and programs through one governed workflow backed by Frappe.</p>
          <ul class="entry-benefits">
            <li><span class="lucide-layout-dashboard" aria-hidden="true" /><div><strong>One operational view</strong><p>See drafts, reviews, and published configurations together.</p></div></li>
            <li><span class="lucide-shield-check" aria-hidden="true" /><div><strong>Controlled by type</strong><p>Every field and lifecycle state comes from the approved Bench schema.</p></div></li>
            <li><span class="lucide-history" aria-hidden="true" /><div><strong>Built for careful changes</strong><p>Clear status, version, and save feedback reduce operational mistakes.</p></div></li>
          </ul>
        </div>

        <form class="sign-in-card" @submit.prevent="signIn">
          <div class="sign-in-heading">
            <span class="sign-in-icon lucide-lock-keyhole" aria-hidden="true" />
            <div><p class="eyebrow">Authorized users</p><h2>Sign in to continue</h2></div>
          </div>
          <div v-if="sessionError" ref="sessionErrorRef" class="form-error" role="alert" tabindex="-1">
            <strong>We could not open the workspace</strong>
            <p>{{ sessionError }}</p>
          </div>
          <FrappeInput
            v-model="username"
            label="User"
            autocomplete="username"
            required
            input-class="entry-input"
            @input="username = String($event)"
          />
          <FrappeInput
            v-model="password"
            label="Password"
            type="password"
            autocomplete="current-password"
            required
            input-class="entry-input"
            @input="password = String($event)"
          />
          <UiButton class="sign-in-button" type="submit" theme="blue" variant="solid" icon-left="lucide-log-in" :loading="isAuthenticating">
            Sign in securely
          </UiButton>
          <p class="sign-in-help">Access is governed by your Frappe role and permissions.</p>
        </form>
      </section>
    </main>
  </div>

  <div v-else class="app-shell">
    <aside class="sidebar" aria-label="Primary navigation">
      <div class="brand-block">
        <span class="brand-mark" aria-hidden="true">BC</span>
        <div><strong>Control Plane</strong><p>Banking operations</p></div>
      </div>

      <nav class="workspace-nav" aria-label="Workspace">
        <button
          type="button"
          aria-label="Overview"
          :class="{ active: currentScreen === 'overview' }"
          :aria-current="currentScreen === 'overview' ? 'page' : undefined"
          @click="goToOverview"
        >
          <span class="lucide-layout-dashboard" aria-hidden="true" /><span>Overview</span>
        </button>
        <p class="nav-label">Configuration library</p>
        <button
          v-for="workspace in workspaces"
          :key="workspace.key"
          type="button"
          :aria-label="workspace.label"
          :class="{ active: activeWorkspace === workspace.key && ['collection', 'editor', 'create'].includes(currentScreen) }"
          :aria-current="activeWorkspace === workspace.key && ['collection', 'editor', 'create'].includes(currentScreen) ? 'page' : undefined"
          @click="selectWorkspace(workspace.key)"
        >
          <span :class="workspace.icon" aria-hidden="true" />
          <span>{{ workspace.label }}</span>
          <span class="nav-count">{{ workspace.key === 'offers' ? offerRows.length : workspace.key === 'products' ? productRows.length : programRows.length }}</span>
        </button>
        <p class="nav-label nav-label--admin">Administration</p>
        <button
          type="button"
          aria-label="Offer types"
          :class="{ active: currentScreen === 'offer-types' }"
          :aria-current="currentScreen === 'offer-types' ? 'page' : undefined"
          @click="openOfferTypes"
        >
          <span class="lucide-panels-top-left" aria-hidden="true" />
          <span>Offer types</span>
          <span class="nav-count">{{ offerTypeCount }}</span>
        </button>
      </nav>

      <div class="sidebar-footer">
        <div class="connection-state"><span aria-hidden="true" />Connected to Frappe</div>
        <section class="session-panel" aria-label="Current account">
          <button
            class="session-toggle"
            type="button"
            aria-label="Account menu"
            :aria-expanded="showSessionPanel"
            aria-controls="session-controls"
            @click="showSessionPanel = !showSessionPanel"
          >
            <span class="user-avatar" aria-hidden="true">{{ sessionUser.slice(0, 1).toUpperCase() }}</span>
            <span class="session-identity"><strong>{{ sessionUser }}</strong><small>System Manager</small></span>
            <span class="lucide-chevron-up session-chevron" :class="{ expanded: showSessionPanel }" aria-hidden="true" />
          </button>
          <div v-show="showSessionPanel" id="session-controls" class="session-body">
            <div v-if="sessionError" ref="sessionErrorRef" class="session-error" role="alert" tabindex="-1">{{ sessionError }}</div>
            <UiButton class="session-action" variant="outline" icon-left="lucide-log-out" :loading="isAuthenticating" @click="signOut">Sign out</UiButton>
          </div>
        </section>
      </div>
    </aside>

    <main id="main-content" class="workspace" tabindex="-1">
      <header class="global-header">
        <div class="global-context">
          <span class="mobile-brand-mark" aria-hidden="true">BC</span>
          <div><strong>Banking configuration</strong><span>Live from Bench</span></div>
        </div>
        <UiButton variant="ghost" icon-left="lucide-refresh-cw" :loading="isLoading" @click="refreshVisibleWorkspace">Sync data</UiButton>
      </header>

      <div class="page-body">
        <section v-if="error && currentScreen !== 'offer-types'" class="error-banner" role="alert" aria-labelledby="data-error-title">
          <div><strong id="data-error-title">Some workspace data could not be loaded</strong><p>{{ error }}</p></div>
          <UiButton variant="outline" icon-left="lucide-refresh-cw" :loading="isLoading" @click="refresh">Retry</UiButton>
        </section>

        <template v-if="currentScreen === 'overview'">
          <header class="page-heading page-heading--overview">
            <div>
              <p class="eyebrow">Operational overview</p>
              <h1>Configuration workspace</h1>
              <p class="page-description">Start with work that needs attention, or open a library to find a specific configuration.</p>
            </div>
            <UiButton theme="blue" variant="solid" icon-left="lucide-plus" :disabled="isLoading" @click="openCreatePanel('offers')">Create offer</UiButton>
          </header>

          <section class="overview-metrics" aria-label="Lifecycle summary">
            <article v-for="metric in overviewMetrics" :key="metric.label" :class="`metric--${metric.tone}`">
              <span class="metric-indicator" aria-hidden="true" />
              <div><strong>{{ metric.value }}</strong><span>{{ metric.label }}</span></div>
            </article>
          </section>

          <div class="overview-grid">
            <section class="panel attention-panel" aria-labelledby="attention-title">
              <div class="panel-heading">
                <div><p class="eyebrow">Work queue</p><h2 id="attention-title">Needs attention</h2></div>
                <span>{{ attentionRows.length }} shown</span>
              </div>
              <div v-if="attentionRows.length" class="compact-list">
                <button v-for="row in attentionRows" :key="`${row.workspace}-${row.id}`" type="button" @click="selectRow(row)">
                  <span :class="['object-icon', workspaces.find((item) => item.key === row.workspace)?.icon]" aria-hidden="true" />
                  <span class="compact-list-main"><strong>{{ row.name }}</strong><small>{{ row.code }} · {{ row.type }}</small></span>
                  <span :class="['status-pill', statusClass(row.status)]">{{ row.status }}</span>
                  <span class="lucide-chevron-right compact-chevron" aria-hidden="true" />
                </button>
              </div>
              <div v-else class="friendly-empty"><span class="lucide-circle-check" aria-hidden="true" /><strong>Nothing needs attention</strong><p>Draft and review work will appear here.</p></div>
            </section>

            <aside class="overview-side">
              <section class="panel" aria-labelledby="library-title">
                <div class="panel-heading"><div><p class="eyebrow">Browse</p><h2 id="library-title">Configuration library</h2></div></div>
                <div class="library-links">
                  <button v-for="workspace in workspaces" :key="workspace.key" type="button" @click="selectWorkspace(workspace.key)">
                    <span :class="['library-icon', workspace.icon]" aria-hidden="true" />
                    <span><strong>{{ workspace.label }}</strong><small>{{ workspace.key === 'offers' ? offerRows.length : workspace.key === 'products' ? productRows.length : programRows.length }} records</small></span>
                    <span class="lucide-arrow-right" aria-hidden="true" />
                  </button>
                  <button type="button" @click="openOfferTypes">
                    <span class="library-icon lucide-panels-top-left" aria-hidden="true" />
                    <span><strong>Offer types</strong><small>{{ offerTypeCount }} schemas</small></span>
                    <span class="lucide-arrow-right" aria-hidden="true" />
                  </button>
                </div>
              </section>

              <section class="panel quick-create" aria-labelledby="quick-create-title">
                <div class="panel-heading"><div><p class="eyebrow">New draft</p><h2 id="quick-create-title">Create configuration</h2></div></div>
                <p>Choose the business object. Its type will define the fields, defaults, and lifecycle.</p>
                <div class="quick-create-actions">
                  <button v-for="workspace in workspaces" :key="workspace.key" type="button" @click="openCreatePanel(workspace.key)">
                    <span :class="workspace.icon" aria-hidden="true" />{{ workspace.kind }}
                  </button>
                </div>
              </section>
            </aside>
          </div>
        </template>

        <OfferTypeWorkspace
          v-else-if="currentScreen === 'offer-types'"
          ref="offerTypeWorkspaceRef"
          @count="offerTypeCount = $event"
          @status="statusMessage = $event"
        />

        <template v-else-if="currentScreen === 'collection'">
          <header class="page-heading">
            <div><p class="eyebrow">Configuration library</p><h1>{{ currentWorkspace.label }}</h1><p class="page-description">Find, review, and open {{ singularLabel === 'Offer' ? 'an' : 'a' }} {{ singularLabel.toLowerCase() }} configuration.</p></div>
            <UiButton theme="blue" variant="solid" icon-left="lucide-plus" :disabled="isLoading" @click="openCreatePanel()">{{ currentWorkspace.createLabel }}</UiButton>
          </header>

          <section class="panel collection-panel" :aria-labelledby="`${activeWorkspace}-list-title`">
            <div class="collection-toolbar">
              <div class="collection-title"><h2 :id="`${activeWorkspace}-list-title`">All {{ currentWorkspace.label.toLowerCase() }}</h2><span>{{ rows.length }} of {{ workspaceRows.length }}</span></div>
              <FrappeInput
                v-model="query"
                :label="`Search ${currentWorkspace.label.toLowerCase()}`"
                placeholder="Search code, name, type, or status"
                icon-left="search"
                input-class="search-input"
                @input="query = String($event)"
              />
            </div>
            <div class="filter-bar" aria-label="Filter by lifecycle status">
              <button v-for="filter in statusFilters" :key="filter.key" type="button" :class="{ active: statusFilter === filter.key }" :aria-pressed="statusFilter === filter.key" @click="statusFilter = filter.key">{{ filter.label }}</button>
            </div>

            <div class="table-shell">
              <table class="record-table">
                <caption class="sr-only">{{ currentWorkspace.label }} loaded from Bench. Open a record to view and edit its configuration.</caption>
                <thead><tr><th>Name</th><th>Type</th><th>Status</th><th>Context</th><th>Updated</th><th><span class="sr-only">Open</span></th></tr></thead>
                <tbody>
                  <tr v-for="row in rows" :key="row.id">
                    <td><button class="record-link" type="button" :aria-label="`Open ${row.code}: ${row.name}`" @click="selectRow(row)"><strong>{{ row.name }}</strong><span>{{ row.code }}</span></button></td>
                    <td>{{ row.type }}</td>
                    <td><span :class="['status-pill', statusClass(row.status)]">{{ row.status }}</span></td>
                    <td><strong class="table-primary">{{ row.context }}</strong><span class="table-secondary">{{ row.signal }}</span></td>
                    <td>{{ row.updated }}</td>
                    <td><button class="row-open" type="button" :aria-label="`Open ${row.code}`" @click="selectRow(row)"><span class="lucide-chevron-right" aria-hidden="true" /></button></td>
                  </tr>
                  <tr v-if="isLoading && !rows.length"><td class="empty-state" colspan="6"><span class="metadata-spinner" aria-hidden="true" /><strong>Loading {{ currentWorkspace.label.toLowerCase() }}…</strong></td></tr>
                  <tr v-else-if="!rows.length">
                    <td class="empty-state" colspan="6">
                      <span class="lucide-search-x" aria-hidden="true" />
                      <template v-if="query || statusFilter !== 'all'"><strong>No records match these filters</strong><p>Try a different search or clear the filters.</p><button type="button" @click="query = ''; statusFilter = 'all'">Clear filters</button></template>
                      <template v-else><strong>No {{ currentWorkspace.label.toLowerCase() }} yet</strong><p>Create the first draft for this library.</p><button type="button" @click="openCreatePanel()">{{ currentWorkspace.createLabel }}</button></template>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>
        </template>

        <section v-else-if="currentScreen === 'create' && showCreatePanel" id="create-panel" ref="createPanelRef" class="create-page" aria-labelledby="create-panel-title" @keydown.esc="closeCreatePanel()">
          <button class="back-link" type="button" :disabled="isCreating" @click="closeCreatePanel()"><span class="lucide-arrow-left" aria-hidden="true" />Back</button>
          <header class="page-heading">
            <div><p class="eyebrow">New {{ singularLabel.toLowerCase() }}</p><h1 id="create-panel-title">Create a draft</h1><p class="page-description">Start with a type and unique code. You will configure the type-defined fields next.</p></div>
          </header>

          <div class="create-layout">
            <form class="panel create-form" @submit.prevent="createCurrent">
              <div class="form-section-heading"><span>1</span><div><h2>Choose the foundation</h2><p>The type controls the schema, defaults, and lifecycle.</p></div></div>
              <div v-if="formError" ref="formErrorRef" class="form-error" role="alert" tabindex="-1"><strong>There is a problem</strong><p>{{ formError }}</p></div>
              <FrappeInput
                v-model="createDraft.objectType"
                id="draft-object-type"
                :label="`${singularLabel} type`"
                type="select"
                required
                :options="workspaceObjectTypes.map((objectType) => ({ label: `${objectType.type_name || objectType.type_code} (${objectType.type_code})`, value: objectType.name }))"
                :aria-invalid="Boolean(formError && !createDraft.objectType)"
                :aria-describedby="formError ? 'draft-form-guidance' : undefined"
              />
              <FrappeInput
                v-model="createDraft.code"
                id="draft-code"
                :label="`${singularLabel} code`"
                required
                autocomplete="off"
                :aria-invalid="Boolean(formError && !createDraft.code.trim())"
                :aria-describedby="formError ? 'draft-form-guidance' : undefined"
                @input="createDraft.code = String($event)"
              />
              <span id="draft-form-guidance" class="sr-only">Type and code are required. The code must be unique within this object kind.</span>
              <p v-if="!workspaceObjectTypes.length" class="inline-guidance">No enabled {{ singularLabel.toLowerCase() }} types are available. Configure one in Bench, then sync the workspace.</p>
              <div class="create-actions">
                <UiButton variant="outline" :disabled="isCreating" @click="closeCreatePanel()">Cancel</UiButton>
                <UiButton type="submit" theme="blue" variant="solid" icon-left="lucide-arrow-right" :loading="isCreating" :disabled="!workspaceObjectTypes.length">Create and configure</UiButton>
              </div>
            </form>

            <aside class="panel type-preview" aria-label="Selected type summary">
              <template v-if="selectedCreateType">
                <span :class="['type-icon', currentWorkspace.icon]" aria-hidden="true" />
                <div><p class="eyebrow">Selected type</p><h2>{{ selectedCreateType.type_name || selectedCreateType.type_code }}</h2><p>{{ selectedCreateType.type_code }}</p></div>
                <dl>
                  <div><dt>Initial status</dt><dd>{{ selectedCreateType.default_status || 'Configured by Bench' }}</dd></div>
                  <div><dt>Schema version</dt><dd>Version {{ selectedCreateType.schema_version || 1 }}</dd></div>
                  <template v-if="currentObjectKind === 'Program'">
                    <div><dt>Program type</dt><dd>{{ selectedCreateType.program_type || 'Not set' }}</dd></div>
                    <div><dt>Program owner</dt><dd>{{ selectedCreateType.program_owner || 'Not set' }}</dd></div>
                  </template>
                </dl>
                <p class="type-preview-note"><span class="lucide-info" aria-hidden="true" />Bench will derive the name, status, classification, and editable fields from this type.</p>
              </template>
              <div v-else class="preview-empty"><span class="lucide-panels-top-left" aria-hidden="true" /><strong>Select a type to preview it</strong><p>You will see its starting status and schema information here.</p></div>
            </aside>
          </div>
        </section>

        <template v-else-if="currentScreen === 'editor'">
          <button class="back-link" type="button" @click="selectWorkspace(activeWorkspace)"><span class="lucide-arrow-left" aria-hidden="true" />Back to {{ currentWorkspace.label.toLowerCase() }}</button>
          <template v-if="selectedRow">
            <header class="editor-heading">
              <div class="editor-title">
                <div><p class="eyebrow">{{ singularLabel }} configuration</p><h1 ref="detailHeadingRef" tabindex="-1">{{ selectedRow.name }}</h1></div>
                <span :class="['status-pill', statusClass(selectedRow.status)]">{{ selectedRow.status }}</span>
              </div>
              <div class="editor-meta"><code>{{ selectedRow.code }}</code><span>{{ selectedRow.type }}</span><span>Version {{ selectedRow.version }}</span><span>Updated {{ selectedRow.updated }}</span></div>
            </header>

            <div class="editor-layout">
              <aside class="editor-sidebar">
                <section class="panel lifecycle-card" aria-labelledby="lifecycle-title">
                  <div class="panel-heading"><div><p class="eyebrow">Current progress</p><h2 id="lifecycle-title">Lifecycle</h2></div></div>
                  <ol class="workflow-steps">
                    <li v-for="(step, index) in workflowSteps" :key="step" :class="{ active: index === activeWorkflowIndex, completed: index < activeWorkflowIndex }" :aria-current="index === activeWorkflowIndex ? 'step' : undefined">
                      <span class="step-marker"><span v-if="index < activeWorkflowIndex" class="lucide-check" aria-hidden="true" /><template v-else>{{ index + 1 }}</template></span>
                      <span><strong>{{ step }}</strong><small>{{ index === activeWorkflowIndex ? 'Current stage' : index < activeWorkflowIndex ? 'Completed' : 'Upcoming' }}</small></span>
                    </li>
                  </ol>
                </section>

                <section v-for="group in detailGroups" :key="group.title" class="panel detail-group">
                  <h2>{{ group.title }}</h2>
                  <dl><template v-for="[label, value] in group.fields" :key="label"><div><dt>{{ label }}</dt><dd>{{ value }}</dd></div></template></dl>
                </section>
              </aside>

              <section class="panel metadata-panel" aria-labelledby="metadata-panel-title">
                <div class="metadata-heading">
                  <div><p class="eyebrow">Type-defined fields</p><h2 id="metadata-panel-title">Configuration</h2><p>Complete the groups defined by the selected object type.</p></div>
                  <span v-if="objectMetadata" class="schema-badge">Schema v{{ objectMetadata.schema_version || 1 }}</span>
                </div>

                <div v-if="isMetadataLoading" class="metadata-state" role="status"><span class="metadata-spinner" aria-hidden="true" />Loading configuration…</div>
                <div v-else-if="metadataLoadError" class="metadata-state metadata-state--error" role="alert"><div><strong>Configuration is unavailable</strong><p>{{ metadataLoadError }}</p></div><UiButton variant="outline" icon-left="lucide-refresh-cw" @click="loadSelectedMetadata">Retry</UiButton></div>
                <form v-else-if="objectMetadata" class="metadata-form" @submit.prevent="saveMetadata">
                  <div v-if="metadataSaveError" ref="metadataErrorRef" class="form-error" role="alert" tabindex="-1"><strong>Changes could not be saved</strong><p>{{ metadataSaveError }}</p></div>
                  <div v-if="objectMetadata.groups.length" class="metadata-grid">
                    <article v-for="group in objectMetadata.groups" :key="groupKey(group)" class="metadata-card">
                      <div class="metadata-card-header"><div><h3>{{ group.name }}</h3><p v-if="group.instructions">{{ group.instructions }}</p></div><span v-if="group.repeatable" class="configuration-pill">Multiple rows</span></div>
                      <div v-if="group.repeatable && !groupRows(group).length" class="metadata-row-empty">No rows added to this group.</div>
                      <section v-for="rowKey in groupRows(group)" :key="rowKey" class="metadata-repeat-row">
                        <div v-if="group.repeatable" class="metadata-row-heading"><strong>Row {{ rowKey }}</strong><button type="button" @click="removeMetadataRow(group, rowKey)">Remove</button></div>
                        <div class="metadata-fields">
                          <div v-for="field in group.fields" :key="field.field_key" class="metadata-field">
                            <label :for="fieldId(group, rowKey, field)"><span>{{ field.label }} <em v-if="field.required">Required</em></span><small>{{ field.data_type || 'Data' }}<template v-if="field.source_type"> · {{ field.source_type }}</template></small></label>
                            <select v-if="field.data_type === 'Select'" :id="fieldId(group, rowKey, field)" :value="metadataValue(group, rowKey, field)" :required="field.required" :aria-invalid="metadataInvalidFieldId === fieldId(group, rowKey, field)" @change="updateMetadataValue(group, rowKey, field, $event)"><option value="">Select an option</option><option v-for="option in selectOptions(field)" :key="option" :value="option">{{ option }}</option></select>
                            <label v-else-if="field.data_type === 'Check'" class="metadata-checkbox"><input :id="fieldId(group, rowKey, field)" type="checkbox" :checked="Boolean(metadataValue(group, rowKey, field))" @change="updateMetadataValue(group, rowKey, field, $event)" /><span>Enabled</span></label>
                            <textarea v-else-if="isTextArea(field)" :id="fieldId(group, rowKey, field)" :value="String(metadataValue(group, rowKey, field))" :required="field.required" :rows="field.data_type === 'JSON' || field.data_type === 'Long Text' ? 5 : 3" :aria-invalid="metadataInvalidFieldId === fieldId(group, rowKey, field)" @input="updateMetadataValue(group, rowKey, field, $event)" />
                            <input v-else :id="fieldId(group, rowKey, field)" :type="inputType(field)" :step="field.data_type === 'Int' ? 1 : field.data_type === 'Float' || field.data_type === 'Currency' ? 'any' : undefined" :value="String(metadataValue(group, rowKey, field))" :required="field.required" :aria-invalid="metadataInvalidFieldId === fieldId(group, rowKey, field)" @input="updateMetadataValue(group, rowKey, field, $event)" />
                            <p v-if="field.instructions" class="metadata-help">{{ field.instructions }}</p>
                          </div>
                        </div>
                      </section>
                      <button v-if="group.repeatable" class="add-row-button" type="button" @click="addMetadataRow(group)"><span class="lucide-plus" aria-hidden="true" />Add row</button>
                    </article>
                  </div>
                  <div v-else class="metadata-state">This type has no enabled configuration groups.</div>
                  <div class="metadata-actions" :class="{ dirty: isMetadataDirty }">
                    <div><strong>{{ isMetadataDirty ? 'Unsaved changes' : 'All changes saved' }}</strong><p>{{ isMetadataDirty ? 'Review your edits, then save them to Bench.' : 'This configuration is synchronized with Bench.' }}</p></div>
                    <div class="metadata-action-buttons"><UiButton variant="ghost" :disabled="!isMetadataDirty || isSavingMetadata" @click="discardMetadataChanges">Discard</UiButton><UiButton type="submit" theme="blue" variant="solid" icon-left="lucide-save" :loading="isSavingMetadata" :disabled="!isMetadataDirty">Save changes</UiButton></div>
                  </div>
                </form>
              </section>
            </div>
          </template>
          <section v-else class="panel friendly-empty"><span class="lucide-file-question" aria-hidden="true" /><strong>This record is no longer available</strong><p>Return to the library and choose another configuration.</p><UiButton variant="outline" @click="selectWorkspace(activeWorkspace)">Back to library</UiButton></section>
        </template>
      </div>
    </main>
  </div>
</template>
