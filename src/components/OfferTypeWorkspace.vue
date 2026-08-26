<script setup lang="ts">
import { computed, nextTick, onMounted, ref } from 'vue'
import {
  createOfferTypeDefinition,
  getOfferTypeDefinition,
  listAvailableOfferTypeWidgets,
  listOfferTypeDefinitions,
  runOfferTypeMutation,
  validateOfferTypeDefinition,
  type AvailableWidget,
  type DefinitionState,
  type ObjectTypeAdminMutation,
  type ObjectTypeConnectionDefinition,
  type ObjectTypeDefinition,
  type ObjectTypeDefinitionSummary,
  type ObjectTypeFieldDefinition,
  type ObjectTypeGroupDefinition,
  type ObjectTypeMappingDefinition,
  type ObjectTypeStatusDefinition,
  type ObjectTypeValidationResult,
  type ObjectTypeWidgetDefinition,
} from '../api/frappe'
import UiButton from './UiButton.vue'

type View = 'list' | 'create' | 'editor'
type TabKey = 'groups' | 'statuses' | 'mappings' | 'connections' | 'widgets'
type FormMode = 'identity' | 'group' | 'field' | 'status' | 'action' | 'mapping' | 'connection' | null
type StateFilter = DefinitionState | 'All'

const emit = defineEmits<{
  count: [value: number]
  status: [value: string]
}>()

const tabs: Array<{ key: TabKey; label: string; icon: string }> = [
  { key: 'groups', label: 'Groups & fields', icon: 'lucide-panels-top-left' },
  { key: 'statuses', label: 'Statuses', icon: 'lucide-workflow' },
  { key: 'mappings', label: 'Mappings', icon: 'lucide-git-compare-arrows' },
  { key: 'connections', label: 'Connections', icon: 'lucide-plug-zap' },
  { key: 'widgets', label: 'Widgets', icon: 'lucide-layout-grid' },
]

const dataTypes = [
  'Data', 'Small Text', 'Long Text', 'Int', 'Float', 'Currency', 'Check',
  'Date', 'Datetime', 'Select', 'Link', 'User', 'JSON',
]
const sourceTypes = [
  'Manual', 'StaticOptions', 'DocType', 'Connection', 'Rule',
  'ContentBlock', 'User', 'Group', 'LinkColumn',
]
const exportTargets = ['Fulfillment', 'Pricing', 'Export', 'Data Platform']

const view = ref<View>('list')
const activeTab = ref<TabKey>('groups')
const offerTypes = ref<ObjectTypeDefinitionSummary[]>([])
const selected = ref<ObjectTypeDefinition | null>(null)
const availableWidgets = ref<AvailableWidget[]>([])
const query = ref('')
const stateFilter = ref<StateFilter>('All')
const isLoading = ref(false)
const isSaving = ref(false)
const isValidating = ref(false)
const error = ref('')
const success = ref('')
const formMode = ref<FormMode>(null)
const editingId = ref('')
const parentId = ref('')
const formError = ref('')
const formRef = ref<HTMLElement | null>(null)
const headingRef = ref<HTMLElement | null>(null)
const validationResult = ref<ObjectTypeValidationResult | null>(null)

const createDraft = ref({
  type_name: '',
  type_code: '',
  default_code_prefix: 'OFF',
  version_policy: 'Immutable After Use',
})

const identityDraft = ref({
  type_name: '',
  default_code_prefix: '',
  version_policy: 'Immutable After Use',
  enabled: true,
})

const groupDraft = ref({
  friendly_name: '',
  database_name: '',
  instructions: '',
  color: '#5b2a86',
  repeatable: false,
})

const fieldDraft = ref({
  friendly_name: '',
  field_key: '',
  instructions: '',
  data_type: 'Data',
  source_type: 'Manual',
  options: '',
  required: false,
  unique_identifier: false,
})

const statusDraft = ref({
  status_name: '',
  status_group: '',
  color: '#d9ebe5',
  is_default: false,
  offers_editable: true,
  validate_required_fields: false,
  allowed_roles: 'Everyone',
})

const actionDraft = ref({
  action_code: '',
  label: '',
  target_status: '',
  allowed_roles: 'Everyone',
  confirmation_text: '',
  validate_required_fields: true,
})

const mappingDraft = ref({
  mapping_name: '',
  export_profile: '',
  target_system: 'Export',
  source_group_key: '',
  source_field_key: '',
  target_path: '',
})

const connectionDraft = ref({
  display_name: '',
  code: '',
  target_object_kind: 'Offer',
  target_doctype: '',
  cardinality: 'Many' as 'One' | 'Many',
})

const filteredOfferTypes = computed(() => {
  const term = query.value.trim().toLowerCase()
  return offerTypes.value.filter((offerType) => {
    const state = offerType.definition_state || 'Draft'
    const matchesState = stateFilter.value === 'All' || state === stateFilter.value
    const matchesSearch = !term || [offerType.type_name, offerType.type_code, offerType.name]
      .some((value) => String(value || '').toLowerCase().includes(term))
    return matchesState && matchesSearch
  })
})

const groups = computed(() => [...(selected.value?.groups ?? [])].sort(byOrder))
const statuses = computed(() => [...(selected.value?.statuses ?? [])].sort(byOrder))
const mappings = computed(() => selected.value?.mapping_profiles ?? selected.value?.mappings ?? [])
const connections = computed(() => [...(selected.value?.connections ?? [])].sort(byOrder))
const configuredWidgets = computed(() => [...(selected.value?.widgets ?? [])].sort(byOrder))
const isDraft = computed(() => selected.value?.definition_state === 'Draft')
const canEdit = computed(() => selected.value?.capabilities?.can_edit !== false && isDraft.value)
const modifiedToken = computed(() => selected.value?.audit?.updated_at || selected.value?.modified)
const selectedName = computed(() => selected.value?.type_name || selected.value?.type_code || 'Offer type')

const tabCounts = computed<Record<TabKey, number>>(() => ({
  groups: groups.value.length,
  statuses: statuses.value.length,
  mappings: mappings.value.length,
  connections: connections.value.length,
  widgets: configuredWidgets.value.filter((widget) => asBool(widget.enabled)).length,
}))

const widgetRows = computed(() => {
  const registry = availableWidgets.value.length
    ? availableWidgets.value
    : [
        { registry_key: 'connections', display_name: 'Connections', description: 'Related business objects and records.' },
        { registry_key: 'files', display_name: 'Files', description: 'Attachments governed by Frappe permissions.' },
        { registry_key: 'notes_comments', display_name: 'Notes / comments', description: 'Operator notes and activity discussion.' },
      ]
  return registry.map((available, index) => {
    const configured = configuredWidgets.value.find((widget) => widget.registry_key === available.registry_key)
    return {
      ...available,
      ...(configured ?? {}),
      registry_key: available.registry_key,
      display_name: configured?.display_name || available.display_name,
      display_order: configured?.display_order ?? index + 1,
      enabled: configured?.enabled ?? false,
    } as AvailableWidget & ObjectTypeWidgetDefinition
  }).sort(byOrder)
})

function byOrder(left: { display_order?: number }, right: { display_order?: number }) {
  return (left.display_order ?? 0) - (right.display_order ?? 0)
}

function asBool(value: boolean | number | undefined) {
  return value === true || value === 1
}

function groupId(group: ObjectTypeGroupDefinition) {
  return group.group_id || group.name || group.database_name
}

function fieldId(field: ObjectTypeFieldDefinition) {
  return field.field_id || field.field_key
}

function statusId(status: ObjectTypeStatusDefinition) {
  return status.status_id || status.name || status.status_name
}

function mappingId(mapping: ObjectTypeMappingDefinition) {
  return mapping.mapping_id || mapping.name || mapping.mapping_name || ''
}

function connectionId(connection: ObjectTypeConnectionDefinition) {
  return connection.connection_id || connection.name || connection.code || ''
}

function groupLabel(group: ObjectTypeGroupDefinition) {
  return group.friendly_name || group.name || group.database_name
}

function fieldLabel(field: ObjectTypeFieldDefinition) {
  return field.friendly_name || field.label || field.field_key
}

function mappingLabel(mapping: ObjectTypeMappingDefinition) {
  return mapping.mapping_name || mapping.name || 'Mapping profile'
}

function connectionLabel(connection: ObjectTypeConnectionDefinition) {
  return connection.display_name || connection.connection_name || connection.name || connection.code || 'Connection'
}

function formatDate(value?: string) {
  if (!value) return 'Not published'
  const date = new Date(value.replace(' ', 'T'))
  if (Number.isNaN(date.getTime())) return value
  return new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric' }).format(date)
}

function apiError(err: unknown, fallback: string) {
  const detail = err instanceof Error ? err.message : ''
  if (/Failed to fetch|NetworkError|Load failed/i.test(detail)) {
    return `${fallback} The Frappe site could not be reached. Confirm Bench is running, then retry.`
  }
  if (/404|not found|not whitelisted|No module named/i.test(detail)) {
    return `${fallback} The Object Type administration API is not installed on this site.`
  }
  if (/permission|not permitted|403/i.test(detail)) {
    return `${fallback} Your Frappe role does not permit this operation.`
  }
  if (/conflict|409/i.test(detail)) {
    return `${fallback} This definition changed in another session. Reload it before trying again.`
  }
  return detail || fallback
}

function announce(message: string) {
  success.value = message
  error.value = ''
  emit('status', message)
}

function clearMessages() {
  error.value = ''
  success.value = ''
  formError.value = ''
}

function makeIdempotencyKey(operation: string) {
  return `${operation}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
}

async function focusForm() {
  await nextTick()
  formRef.value?.querySelector<HTMLElement>('input, select, textarea, button')?.focus()
}

async function loadList(quiet = false) {
  if (!quiet) isLoading.value = true
  error.value = ''
  try {
    const result = await listOfferTypeDefinitions()
    offerTypes.value = result.items
    emit('count', result.total ?? result.items.length)
    if (!quiet) announce('Offer types synchronized from Bench.')
  } catch (err) {
    error.value = apiError(err, 'Offer types could not be loaded.')
  } finally {
    if (!quiet) isLoading.value = false
  }
}

async function reloadSelected() {
  if (!selected.value) return
  const name = selected.value.name
  selected.value = await getOfferTypeDefinition(name)
}

async function openOfferType(offerType: ObjectTypeDefinitionSummary) {
  clearMessages()
  isLoading.value = true
  try {
    selected.value = await getOfferTypeDefinition(offerType.name)
    view.value = 'editor'
    activeTab.value = 'groups'
    validationResult.value = null
    await nextTick()
    headingRef.value?.focus()
    void loadWidgetRegistry()
  } catch (err) {
    error.value = apiError(err, 'This Offer Type could not be opened.')
  } finally {
    isLoading.value = false
  }
}

function openCreate() {
  clearMessages()
  createDraft.value = {
    type_name: '',
    type_code: '',
    default_code_prefix: 'OFF',
    version_policy: 'Immutable After Use',
  }
  view.value = 'create'
  void focusForm()
}

function returnToList() {
  if (isSaving.value) return
  selected.value = null
  validationResult.value = null
  closeForm()
  view.value = 'list'
  if (!offerTypes.value.length) void loadList()
  void nextTick(() => headingRef.value?.focus())
}

function normalizeCode(value: string) {
  return value.trim().replace(/[^a-zA-Z0-9]+/g, '_').replace(/^_+|_+$/g, '')
}

function deriveTypeCode() {
  if (createDraft.value.type_code) return
  createDraft.value.type_code = normalizeCode(createDraft.value.type_name)
}

function deriveGroupKey() {
  if (groupDraft.value.database_name) return
  groupDraft.value.database_name = normalizeCode(groupDraft.value.friendly_name)
}

function deriveFieldKey() {
  if (fieldDraft.value.field_key) return
  fieldDraft.value.field_key = normalizeCode(fieldDraft.value.friendly_name)
}

function deriveActionCode() {
  if (actionDraft.value.action_code) return
  actionDraft.value.action_code = normalizeCode(actionDraft.value.label).toLowerCase()
}

function deriveConnectionCode() {
  if (connectionDraft.value.code) return
  connectionDraft.value.code = normalizeCode(connectionDraft.value.display_name)
}

async function submitCreate() {
  clearMessages()
  const typeName = createDraft.value.type_name.trim()
  const typeCode = normalizeCode(createDraft.value.type_code)
  if (!typeName || !typeCode) {
    formError.value = 'Enter a display name and stable type code.'
    await focusForm()
    return
  }

  isSaving.value = true
  try {
    const created = await createOfferTypeDefinition({
      type_name: typeName,
      type_code: typeCode,
      default_code_prefix: normalizeCode(createDraft.value.default_code_prefix).toUpperCase(),
      version_policy: createDraft.value.version_policy,
      idempotency_key: makeIdempotencyKey('create-offer-type'),
    })
    selected.value = created
    view.value = 'editor'
    activeTab.value = 'groups'
    await loadList(true)
    announce(`${created.type_name || created.type_code} was created as a draft.`)
    await nextTick()
    headingRef.value?.focus()
  } catch (err) {
    formError.value = apiError(err, 'The Offer Type could not be created.')
    await focusForm()
  } finally {
    isSaving.value = false
  }
}

async function runMutation(
  method: ObjectTypeAdminMutation,
  payload: Record<string, unknown>,
  message: string,
) {
  if (!selected.value) return false
  clearMessages()
  isSaving.value = true
  try {
    await runOfferTypeMutation(method, selected.value.name, payload, modifiedToken.value)
    await reloadSelected()
    await loadList(true)
    announce(message)
    return true
  } catch (err) {
    error.value = apiError(err, 'The change could not be saved.')
    await nextTick()
    formRef.value?.focus()
    return false
  } finally {
    isSaving.value = false
  }
}

async function validateDefinition() {
  if (!selected.value) return
  clearMessages()
  isValidating.value = true
  try {
    validationResult.value = await validateOfferTypeDefinition(selected.value.name, modifiedToken.value)
    const issues = validationResult.value.errors?.length ?? 0
    announce(issues ? `Validation found ${issues} issue${issues === 1 ? '' : 's'}.` : 'Validation passed. This draft is ready to publish.')
  } catch (err) {
    error.value = apiError(err, 'The Offer Type could not be validated.')
  } finally {
    isValidating.value = false
  }
}

async function publishDefinition() {
  if (!selected.value || !window.confirm(`Publish ${selectedName.value}? New Offers will use the new schema version.`)) return
  const ok = await runMutation(
    'publish_object_type',
    { idempotency_key: makeIdempotencyKey('publish-offer-type') },
    `${selectedName.value} was published successfully.`,
  )
  if (ok) validationResult.value = null
}

async function retireDefinition() {
  if (!selected.value || !window.confirm(`Retire ${selectedName.value}? Existing Offers remain readable, but new Offers cannot use it.`)) return
  await runMutation('retire_object_type', {}, `${selectedName.value} was retired.`)
}

async function restoreDefinition() {
  await runMutation('restore_object_type', {}, `${selectedName.value} was restored.`)
}

async function startDraft() {
  if (!selected.value) return
  await runMutation(
    'update_object_type',
    {
      type_name: selected.value.type_name,
      default_code_prefix: selected.value.default_code_prefix,
      version_policy: selected.value.version_policy,
    },
    `An editable draft for ${selectedName.value} is ready.`,
  )
}

function closeForm() {
  formMode.value = null
  editingId.value = ''
  parentId.value = ''
  formError.value = ''
}

function editIdentity() {
  if (!selected.value) return
  identityDraft.value = {
    type_name: selected.value.type_name || '',
    default_code_prefix: selected.value.default_code_prefix || '',
    version_policy: selected.value.version_policy || 'Immutable After Use',
    enabled: asBool(selected.value.enabled),
  }
  formMode.value = 'identity'
  void focusForm()
}

async function saveIdentity() {
  if (!identityDraft.value.type_name.trim()) {
    formError.value = 'Type name is required.'
    return
  }
  const ok = await runMutation('update_object_type', { ...identityDraft.value }, 'Offer Type details were updated.')
  if (ok) closeForm()
}

function openGroupForm(group?: ObjectTypeGroupDefinition) {
  editingId.value = group ? groupId(group) : ''
  groupDraft.value = group
    ? {
        friendly_name: groupLabel(group),
        database_name: group.database_name,
        instructions: group.instructions || '',
        color: group.color || '#5b2a86',
        repeatable: asBool(group.repeatable),
      }
    : { friendly_name: '', database_name: '', instructions: '', color: '#5b2a86', repeatable: false }
  formMode.value = 'group'
  void focusForm()
}

async function saveGroup() {
  if (!groupDraft.value.friendly_name.trim() || !groupDraft.value.database_name.trim()) {
    formError.value = 'Group name and database name are required.'
    return
  }
  const method = editingId.value ? 'update_group' : 'create_group'
  const ok = await runMutation(
    method,
    { group_id: editingId.value || undefined, ...groupDraft.value },
    editingId.value ? 'Group details were updated.' : 'Group was added to the draft.',
  )
  if (ok) closeForm()
}

function openFieldForm(group: ObjectTypeGroupDefinition, field?: ObjectTypeFieldDefinition) {
  parentId.value = groupId(group)
  editingId.value = field ? fieldId(field) : ''
  fieldDraft.value = field
    ? {
        friendly_name: fieldLabel(field),
        field_key: field.field_key,
        instructions: field.instructions || '',
        data_type: field.data_type || 'Data',
        source_type: field.source_type || 'Manual',
        options: Array.isArray(field.options) ? field.options.join('\n') : field.options || '',
        required: Boolean(field.required),
        unique_identifier: Boolean(field.unique_identifier),
      }
    : {
        friendly_name: '', field_key: '', instructions: '', data_type: 'Data', source_type: 'Manual',
        options: '', required: false, unique_identifier: false,
      }
  formMode.value = 'field'
  void focusForm()
}

async function saveField() {
  if (!fieldDraft.value.friendly_name.trim() || !fieldDraft.value.field_key.trim()) {
    formError.value = 'Field name and field key are required.'
    return
  }
  const method = editingId.value ? 'update_field' : 'create_field'
  const ok = await runMutation(
    method,
    { group_id: parentId.value, field_id: editingId.value || undefined, ...fieldDraft.value },
    editingId.value ? 'Field details were updated.' : 'Field was added to the group.',
  )
  if (ok) closeForm()
}

function openStatusForm(status?: ObjectTypeStatusDefinition) {
  editingId.value = status ? statusId(status) : ''
  const roles = status?.allowed_roles
  statusDraft.value = status
    ? {
        status_name: status.status_name,
        status_group: status.status_group || '',
        color: status.color || '#d9ebe5',
        is_default: asBool(status.is_default ?? status.default),
        offers_editable: asBool(status.offers_editable ?? status.editable),
        validate_required_fields: asBool(status.validate_required_fields),
        allowed_roles: Array.isArray(roles) ? roles.join(', ') : roles || 'Everyone',
      }
    : {
        status_name: '', status_group: '', color: '#d9ebe5', is_default: !statuses.value.length,
        offers_editable: true, validate_required_fields: false, allowed_roles: 'Everyone',
      }
  formMode.value = 'status'
  void focusForm()
}

async function saveStatus() {
  if (!statusDraft.value.status_name.trim()) {
    formError.value = 'Status name is required.'
    return
  }
  const method = editingId.value ? 'update_status' : 'create_status'
  const ok = await runMutation(
    method,
    { status_id: editingId.value || undefined, ...statusDraft.value, allowed_roles: splitList(statusDraft.value.allowed_roles) },
    editingId.value ? 'Status policy was updated.' : 'Status was added to the draft.',
  )
  if (ok) closeForm()
}

function openActionForm(status: ObjectTypeStatusDefinition) {
  parentId.value = statusId(status)
  editingId.value = ''
  actionDraft.value = {
    action_code: '', label: '', target_status: '', allowed_roles: 'Everyone',
    confirmation_text: '', validate_required_fields: true,
  }
  formMode.value = 'action'
  void focusForm()
}

async function saveAction() {
  if (!actionDraft.value.label.trim() || !actionDraft.value.action_code.trim() || !actionDraft.value.target_status) {
    formError.value = 'Action label, code, and target status are required.'
    return
  }
  const ok = await runMutation(
    'create_status_action',
    { source_status_id: parentId.value, ...actionDraft.value, allowed_roles: splitList(actionDraft.value.allowed_roles) },
    'Status transition action was added.',
  )
  if (ok) closeForm()
}

function openMappingForm(mapping?: ObjectTypeMappingDefinition) {
  editingId.value = mapping ? mappingId(mapping) : ''
  mappingDraft.value = mapping
    ? {
        mapping_name: mappingLabel(mapping),
        export_profile: mapping.export_profile || '',
        target_system: mapping.target_system || 'Export',
        source_group_key: mapping.source_group_key || '',
        source_field_key: mapping.source_field_key || '',
        target_path: mapping.target_path || '',
      }
    : { mapping_name: '', export_profile: '', target_system: 'Export', source_group_key: '', source_field_key: '', target_path: '' }
  formMode.value = 'mapping'
  void focusForm()
}

async function saveMapping() {
  if (!mappingDraft.value.mapping_name.trim() || !mappingDraft.value.target_path.trim()) {
    formError.value = 'Mapping name and target path are required.'
    return
  }
  const method = editingId.value ? 'update_mapping_profile' : 'create_mapping_profile'
  const ok = await runMutation(
    method,
    { mapping_id: editingId.value || undefined, ...mappingDraft.value },
    editingId.value ? 'Mapping profile was updated.' : 'Mapping profile was added.',
  )
  if (ok) closeForm()
}

function openConnectionForm(connection?: ObjectTypeConnectionDefinition) {
  editingId.value = connection ? connectionId(connection) : ''
  connectionDraft.value = connection
    ? {
        display_name: connectionLabel(connection),
        code: connection.code || '',
        target_object_kind: connection.target_object_kind || 'Offer',
        target_doctype: connection.target_doctype || '',
        cardinality: connection.cardinality || 'Many',
      }
    : { display_name: '', code: '', target_object_kind: 'Offer', target_doctype: '', cardinality: 'Many' }
  formMode.value = 'connection'
  void focusForm()
}

async function saveConnection() {
  if (!connectionDraft.value.display_name.trim() || !connectionDraft.value.code.trim()) {
    formError.value = 'Connection name and code are required.'
    return
  }
  const method = editingId.value ? 'update_connection' : 'create_connection'
  const ok = await runMutation(
    method,
    { connection_id: editingId.value || undefined, ...connectionDraft.value },
    editingId.value ? 'Connection was updated.' : 'Connection was added.',
  )
  if (ok) closeForm()
}

function splitList(value: string) {
  return value.split(',').map((item) => item.trim()).filter(Boolean)
}

async function toggleGroup(group: ObjectTypeGroupDefinition) {
  await runMutation('set_group_enabled', { group_id: groupId(group), enabled: !asBool(group.enabled) }, 'Group availability was updated.')
}

async function toggleField(group: ObjectTypeGroupDefinition, field: ObjectTypeFieldDefinition) {
  await runMutation('set_field_enabled', { group_id: groupId(group), field_id: fieldId(field), enabled: !asBool(field.enabled) }, 'Field availability was updated.')
}

async function toggleStatus(status: ObjectTypeStatusDefinition) {
  await runMutation('set_status_enabled', { status_id: statusId(status), enabled: !asBool(status.enabled) }, 'Status availability was updated.')
}

async function makeDefaultStatus(status: ObjectTypeStatusDefinition) {
  if (asBool(status.is_default ?? status.default)) return
  await runMutation('update_status', { status_id: statusId(status), is_default: true }, `${status.status_name} is now the default status.`)
}

async function toggleConnection(connection: ObjectTypeConnectionDefinition) {
  await runMutation('set_connection_enabled', { connection_id: connectionId(connection), enabled: !asBool(connection.enabled) }, 'Connection availability was updated.')
}

async function reorder(
  method: 'reorder_groups' | 'reorder_fields' | 'reorder_statuses' | 'reorder_connections',
  ids: string[],
  index: number,
  direction: -1 | 1,
  extra: Record<string, unknown> = {},
) {
  const target = index + direction
  if (target < 0 || target >= ids.length) return
  const ordered = [...ids]
  ;[ordered[index], ordered[target]] = [ordered[target], ordered[index]]
  await runMutation(method, { ordered_ids: ordered, ...extra }, 'Display order was updated.')
}

async function toggleWidget(widget: AvailableWidget & ObjectTypeWidgetDefinition) {
  const widgets = widgetRows.value.map((row, index) => ({
    registry_key: row.registry_key,
    display_order: index + 1,
    enabled: row.registry_key === widget.registry_key ? !asBool(row.enabled) : asBool(row.enabled),
    settings: row.settings ?? {},
    visibility_roles: row.visibility_roles ?? [],
  }))
  await runMutation('update_object_type_widgets', { widgets }, `${widget.display_name} widget availability was updated.`)
}

async function reorderWidgets(index: number, direction: -1 | 1) {
  const target = index + direction
  if (target < 0 || target >= widgetRows.value.length) return
  const widgets = widgetRows.value.map((widget) => ({
    registry_key: widget.registry_key,
    enabled: asBool(widget.enabled),
    settings: widget.settings ?? {},
    visibility_roles: widget.visibility_roles ?? [],
  }))
  ;[widgets[index], widgets[target]] = [widgets[target], widgets[index]]
  await runMutation(
    'update_object_type_widgets',
    { widgets: widgets.map((widget, order) => ({ ...widget, display_order: order + 1 })) },
    'Widget display order was updated.',
  )
}

async function loadWidgetRegistry() {
  try {
    availableWidgets.value = await listAvailableOfferTypeWidgets()
  } catch {
    availableWidgets.value = []
  }
}

function activateTab(tab: TabKey) {
  activeTab.value = tab
  closeForm()
  validationResult.value = null
  void nextTick(() => document.getElementById(`offer-type-panel-${tab}`)?.focus())
}

defineExpose({ refresh: loadList })

onMounted(() => {
  void loadList()
})
</script>

<template>
  <section class="offer-type-workspace" aria-label="Offer Type administration">
    <p class="sr-only" aria-live="polite">{{ success }}</p>

    <template v-if="view === 'list'">
      <header class="ot-page-heading">
        <div>
          <p class="eyebrow">Configuration schema</p>
          <h1 ref="headingRef" tabindex="-1">Offer types</h1>
          <p>Define reusable fields, lifecycle policy, mappings, relationships, and runtime widgets.</p>
        </div>
        <UiButton theme="blue" variant="solid" icon-left="lucide-plus" :disabled="isLoading" @click="openCreate">
          New Offer Type
        </UiButton>
      </header>

      <div v-if="error" class="ot-alert ot-alert--error" role="alert">
        <div><strong>Offer types are unavailable</strong><p>{{ error }}</p></div>
        <UiButton variant="outline" icon-left="lucide-refresh-cw" :loading="isLoading" @click="loadList()">Retry</UiButton>
      </div>

      <section class="panel ot-list-panel" aria-labelledby="offer-types-list-title">
        <div class="ot-toolbar">
          <div><h2 id="offer-types-list-title">All Offer Types</h2><span>{{ filteredOfferTypes.length }} of {{ offerTypes.length }}</span></div>
          <label class="ot-search">
            <span>Search Offer Types</span>
            <span class="ot-input-icon"><span class="lucide-search" aria-hidden="true" /><input v-model="query" type="search" placeholder="Search name or code" /></span>
          </label>
        </div>
        <div class="ot-filters" aria-label="Filter by definition state">
          <button v-for="filter in (['All', 'Draft', 'Published', 'Retired'] as StateFilter[])" :key="filter" type="button" :class="{ active: stateFilter === filter }" :aria-pressed="stateFilter === filter" @click="stateFilter = filter">{{ filter }}</button>
        </div>

        <div class="ot-table-shell">
          <table class="ot-table ot-type-table">
            <caption class="sr-only">Offer Types loaded from the Frappe administration API.</caption>
            <thead><tr><th>Offer Type</th><th>State</th><th>Configuration</th><th>Schema</th><th>Updated</th><th>Enabled</th><th aria-label="Open"></th></tr></thead>
            <tbody>
              <tr v-for="offerType in filteredOfferTypes" :key="offerType.name">
                <td><button class="ot-record-link" type="button" @click="openOfferType(offerType)"><strong>{{ offerType.type_name || offerType.type_code }}</strong><span>{{ offerType.type_code }}</span></button></td>
                <td><span :class="['ot-state', `ot-state--${(offerType.definition_state || 'Draft').toLowerCase()}`]">{{ offerType.definition_state || 'Draft' }}</span></td>
                <td><strong class="ot-cell-primary">{{ offerType.group_count ?? offerType.groups?.length ?? 0 }} groups</strong><span class="ot-cell-secondary">{{ offerType.field_count ?? 0 }} fields · {{ offerType.status_count ?? offerType.statuses?.length ?? 0 }} statuses</span></td>
                <td>Version {{ offerType.schema_version || 1 }}</td>
                <td>{{ formatDate(offerType.audit?.updated_at || offerType.modified) }}</td>
                <td><span :class="['ot-availability', { off: !asBool(offerType.enabled) }]">{{ asBool(offerType.enabled) ? 'Enabled' : 'Disabled' }}</span></td>
                <td><button class="ot-icon-button" type="button" :aria-label="`Open ${offerType.type_name || offerType.type_code}`" @click="openOfferType(offerType)"><span class="lucide-chevron-right" aria-hidden="true" /></button></td>
              </tr>
              <tr v-if="isLoading && !offerTypes.length"><td colspan="7" class="ot-empty"><span class="metadata-spinner" aria-hidden="true" /><strong>Loading Offer Types…</strong></td></tr>
              <tr v-else-if="!filteredOfferTypes.length"><td colspan="7" class="ot-empty"><span class="lucide-panels-top-left" aria-hidden="true" /><strong>{{ offerTypes.length ? 'No Offer Types match these filters' : 'No Offer Types yet' }}</strong><p>{{ offerTypes.length ? 'Try a different search or definition state.' : 'Create the first governed schema for Offers.' }}</p><button v-if="offerTypes.length" type="button" @click="query = ''; stateFilter = 'All'">Clear filters</button><button v-else type="button" @click="openCreate">Create Offer Type</button></td></tr>
            </tbody>
          </table>
        </div>
      </section>
    </template>

    <template v-else-if="view === 'create'">
      <button class="ot-back" type="button" :disabled="isSaving" @click="returnToList"><span class="lucide-arrow-left" aria-hidden="true" />Back to Offer Types</button>
      <header class="ot-page-heading">
        <div><p class="eyebrow">New schema</p><h1>Create an Offer Type</h1><p>Create the stable identity first. Groups, fields, statuses, and integrations come next.</p></div>
      </header>

      <div class="ot-create-layout">
        <form ref="formRef" class="panel ot-form" @submit.prevent="submitCreate">
          <div class="ot-section-heading"><span>1</span><div><h2>Type identity</h2><p>Codes become durable API and database identifiers after publication.</p></div></div>
          <div v-if="formError" class="ot-alert ot-alert--error" role="alert" tabindex="-1"><div><strong>Check the type details</strong><p>{{ formError }}</p></div></div>
          <div class="ot-form-grid">
            <label><span>Type name <em>Required</em></span><input v-model="createDraft.type_name" required autocomplete="off" placeholder="e.g. Business Checking Offer" @blur="deriveTypeCode" /></label>
            <label><span>Type code <em>Required</em></span><input v-model="createDraft.type_code" required autocomplete="off" placeholder="Business_Checking_Offer" /><small>Letters, numbers, and underscores. Immutable after publication.</small></label>
            <label><span>Offer code prefix</span><input v-model="createDraft.default_code_prefix" autocomplete="off" placeholder="OFF" /></label>
            <label><span>Version policy</span><select v-model="createDraft.version_policy"><option>Immutable After Use</option><option>Manual</option></select></label>
          </div>
          <div class="ot-form-actions"><UiButton variant="outline" :disabled="isSaving" @click="returnToList">Cancel</UiButton><UiButton type="submit" theme="blue" variant="solid" icon-left="lucide-arrow-right" :loading="isSaving">Create draft</UiButton></div>
        </form>

        <aside class="panel ot-guidance-card">
          <span class="lucide-shield-check" aria-hidden="true" />
          <div><p class="eyebrow">Safe starting point</p><h2>Draft first, publish when ready</h2></div>
          <ol><li><div><strong>Create the identity</strong><span>No runtime schema changes yet.</span></div></li><li><div><strong>Configure five areas</strong><span>Add fields, lifecycle policy, mappings, connections, and widgets.</span></div></li><li><div><strong>Validate and publish</strong><span>Bench materializes one complete schema version atomically.</span></div></li></ol>
        </aside>
      </div>
    </template>

    <template v-else-if="view === 'editor' && selected">
      <button class="ot-back" type="button" :disabled="isSaving" @click="returnToList"><span class="lucide-arrow-left" aria-hidden="true" />Back to Offer Types</button>

      <header class="ot-editor-heading">
        <div class="ot-editor-title">
          <div><p class="eyebrow">Offer Type</p><h1 ref="headingRef" tabindex="-1">{{ selectedName }}</h1></div>
          <span :class="['ot-state', `ot-state--${selected.definition_state.toLowerCase()}`]">{{ selected.definition_state }}</span>
        </div>
        <div class="ot-editor-meta"><code>{{ selected.type_code }}</code><span>Schema v{{ selected.schema_version || 1 }}</span><span>{{ asBool(selected.enabled) ? 'Enabled for use' : 'Disabled' }}</span><span>Updated {{ formatDate(selected.audit?.updated_at || selected.modified) }}</span></div>
        <div class="ot-editor-actions">
          <UiButton v-if="canEdit" variant="outline" icon-left="lucide-settings-2" :disabled="isSaving" @click="editIdentity">Edit details</UiButton>
          <UiButton v-if="canEdit" variant="outline" icon-left="lucide-shield-check" :loading="isValidating" :disabled="isSaving" @click="validateDefinition">Validate</UiButton>
          <UiButton v-if="canEdit" theme="blue" variant="solid" icon-left="lucide-upload-cloud" :loading="isSaving" @click="publishDefinition">Publish</UiButton>
          <UiButton v-else-if="selected.definition_state === 'Published'" variant="outline" icon-left="lucide-pencil-line" :loading="isSaving" @click="startDraft">Create editable draft</UiButton>
          <UiButton v-if="selected.definition_state === 'Published' && selected.capabilities?.can_retire !== false" variant="ghost" icon-left="lucide-archive" :disabled="isSaving" @click="retireDefinition">Retire</UiButton>
          <UiButton v-if="selected.definition_state === 'Retired' && selected.capabilities?.can_restore !== false" variant="outline" icon-left="lucide-rotate-ccw" :loading="isSaving" @click="restoreDefinition">Restore</UiButton>
        </div>
      </header>

      <div v-if="error" class="ot-alert ot-alert--error" role="alert"><div><strong>That change did not complete</strong><p>{{ error }}</p></div><UiButton variant="outline" icon-left="lucide-refresh-cw" :loading="isLoading" @click="reloadSelected">Reload</UiButton></div>
      <div v-if="success" class="ot-alert ot-alert--success" role="status"><span class="lucide-circle-check" aria-hidden="true" /><div><strong>Bench is up to date</strong><p>{{ success }}</p></div></div>
      <div v-if="!canEdit" class="ot-readonly-notice"><span class="lucide-lock-keyhole" aria-hidden="true" /><p><strong>{{ selected.definition_state }} revision</strong> Configuration is read-only. Existing Offers continue using schema version {{ selected.schema_version || 1 }}.</p></div>

      <section v-if="formMode === 'identity'" ref="formRef" class="panel ot-inline-form" tabindex="-1" aria-labelledby="identity-form-title">
        <form @submit.prevent="saveIdentity">
          <div class="ot-inline-heading"><div><p class="eyebrow">Type settings</p><h2 id="identity-form-title">Edit details</h2></div><button type="button" aria-label="Close details form" @click="closeForm"><span class="lucide-x" aria-hidden="true" /></button></div>
          <div v-if="formError" class="ot-inline-error" role="alert">{{ formError }}</div>
          <div class="ot-form-grid">
            <label><span>Type name <em>Required</em></span><input v-model="identityDraft.type_name" required /></label>
            <label><span>Offer code prefix</span><input v-model="identityDraft.default_code_prefix" /></label>
            <label><span>Version policy</span><select v-model="identityDraft.version_policy"><option>Immutable After Use</option><option>Manual</option></select></label>
            <label class="ot-check"><input v-model="identityDraft.enabled" type="checkbox" /><span>Enabled for new Offers</span></label>
          </div>
          <div class="ot-form-actions"><UiButton variant="ghost" :disabled="isSaving" @click="closeForm">Cancel</UiButton><UiButton type="submit" theme="blue" variant="solid" icon-left="lucide-save" :loading="isSaving">Save details</UiButton></div>
        </form>
      </section>

      <section v-if="validationResult" class="panel ot-validation" aria-labelledby="validation-title">
        <div><span :class="validationResult.valid ? 'lucide-badge-check' : 'lucide-triangle-alert'" aria-hidden="true" /><div><h2 id="validation-title">{{ validationResult.valid ? 'Ready to publish' : 'Validation needs attention' }}</h2><p>{{ validationResult.valid ? 'No blocking schema issues were found.' : 'Resolve each blocking issue before publication.' }}</p></div></div>
        <ul v-if="validationResult.errors?.length"><li v-for="issue in validationResult.errors" :key="`${issue.path}-${issue.code}`"><code v-if="issue.path">{{ issue.path }}</code><span>{{ issue.message }}</span></li></ul>
        <ul v-if="validationResult.warnings?.length" class="ot-warnings"><li v-for="(warning, index) in validationResult.warnings" :key="index">{{ typeof warning === 'string' ? warning : warning.message }}</li></ul>
      </section>

      <div class="ot-tabs-shell">
        <div class="ot-tabs" role="tablist" aria-label="Offer Type configuration areas">
          <button v-for="tab in tabs" :id="`offer-type-tab-${tab.key}`" :key="tab.key" type="button" role="tab" :aria-selected="activeTab === tab.key" :aria-controls="`offer-type-panel-${tab.key}`" :tabindex="activeTab === tab.key ? 0 : -1" :class="{ active: activeTab === tab.key }" @click="activateTab(tab.key)"><span :class="tab.icon" aria-hidden="true" /><span>{{ tab.label }}</span><small>{{ tabCounts[tab.key] }}</small></button>
        </div>
      </div>

      <section v-if="activeTab === 'groups'" id="offer-type-panel-groups" class="panel ot-config-panel" role="tabpanel" aria-labelledby="offer-type-tab-groups" tabindex="-1">
        <div class="ot-panel-heading"><div><p class="eyebrow">Schema layout</p><h2>Groups & fields</h2><p>Organize the data operators complete on each Offer.</p></div><UiButton v-if="canEdit" theme="blue" variant="solid" icon-left="lucide-plus" :disabled="isSaving" @click="openGroupForm()">New group</UiButton></div>

        <form v-if="formMode === 'group'" ref="formRef" class="ot-inline-form ot-inline-form--embedded" @submit.prevent="saveGroup">
          <div class="ot-inline-heading"><div><p class="eyebrow">{{ editingId ? 'Update group' : 'New group' }}</p><h3>{{ editingId ? 'Edit group details' : 'Add a data group' }}</h3></div><button type="button" aria-label="Close group form" @click="closeForm"><span class="lucide-x" aria-hidden="true" /></button></div>
          <div v-if="formError" class="ot-inline-error" role="alert">{{ formError }}</div>
          <div class="ot-form-grid">
            <label><span>Group name <em>Required</em></span><input v-model="groupDraft.friendly_name" required placeholder="Associated base offer" @blur="deriveGroupKey" /></label>
            <label><span>Database name <em>Required</em></span><input v-model="groupDraft.database_name" required placeholder="Associated_Base_Offer" :readonly="Boolean(editingId)" /></label>
            <label><span>Instructions</span><textarea v-model="groupDraft.instructions" rows="2" placeholder="Tell operators what belongs in this group." /></label>
            <label><span>Group color</span><input v-model="groupDraft.color" type="color" /></label>
            <label class="ot-check"><input v-model="groupDraft.repeatable" type="checkbox" /><span>Allow multiple rows</span></label>
          </div>
          <div class="ot-form-actions"><UiButton variant="ghost" @click="closeForm">Cancel</UiButton><UiButton type="submit" theme="blue" variant="solid" icon-left="lucide-save" :loading="isSaving">{{ editingId ? 'Save group' : 'Add group' }}</UiButton></div>
        </form>

        <form v-if="formMode === 'field'" ref="formRef" class="ot-inline-form ot-inline-form--embedded" @submit.prevent="saveField">
          <div class="ot-inline-heading"><div><p class="eyebrow">{{ editingId ? 'Update field' : 'New data field' }}</p><h3>{{ editingId ? 'Edit field behavior' : `Add a field to ${groups.find((group) => groupId(group) === parentId) ? groupLabel(groups.find((group) => groupId(group) === parentId)!) : 'group'}` }}</h3></div><button type="button" aria-label="Close field form" @click="closeForm"><span class="lucide-x" aria-hidden="true" /></button></div>
          <div v-if="formError" class="ot-inline-error" role="alert">{{ formError }}</div>
          <div class="ot-form-grid">
            <label><span>Field name <em>Required</em></span><input v-model="fieldDraft.friendly_name" required placeholder="Base Offer Name" @blur="deriveFieldKey" /></label>
            <label><span>Field key <em>Required</em></span><input v-model="fieldDraft.field_key" required placeholder="Base_Offer_Name" :readonly="Boolean(editingId)" /></label>
            <label><span>Data type</span><select v-model="fieldDraft.data_type"><option v-for="type in dataTypes" :key="type">{{ type }}</option></select></label>
            <label><span>Source</span><select v-model="fieldDraft.source_type"><option v-for="source in sourceTypes" :key="source">{{ source }}</option></select></label>
            <label v-if="fieldDraft.data_type === 'Select' || fieldDraft.source_type === 'StaticOptions'"><span>Options</span><textarea v-model="fieldDraft.options" rows="3" placeholder="One option per line" /></label>
            <label><span>Instructions</span><textarea v-model="fieldDraft.instructions" rows="3" placeholder="Explain the value and any constraints." /></label>
            <label class="ot-check"><input v-model="fieldDraft.required" type="checkbox" /><span>Required on save</span></label>
            <label class="ot-check"><input v-model="fieldDraft.unique_identifier" type="checkbox" /><span>Unique identifier</span></label>
          </div>
          <div class="ot-form-actions"><UiButton variant="ghost" @click="closeForm">Cancel</UiButton><UiButton type="submit" theme="blue" variant="solid" icon-left="lucide-save" :loading="isSaving">{{ editingId ? 'Save field' : 'Add field' }}</UiButton></div>
        </form>

        <div v-if="groups.length" class="ot-group-list">
          <article v-for="(group, groupIndex) in groups" :key="groupId(group)" class="ot-group-card">
            <header>
              <span class="ot-color" :style="{ backgroundColor: group.color || '#5b2a86' }" aria-hidden="true" />
              <div><h3>{{ groupLabel(group) }}</h3><p><code>{{ group.database_name }}</code><span>{{ group.fields?.length ?? group.field_count ?? 0 }} fields</span><span v-if="asBool(group.repeatable)">Repeatable</span></p></div>
              <span :class="['ot-availability', { off: !asBool(group.enabled) }]">{{ asBool(group.enabled) ? 'Enabled' : 'Disabled' }}</span>
              <div v-if="canEdit" class="ot-row-actions">
                <button type="button" :disabled="groupIndex === 0 || isSaving" :aria-label="`Move ${groupLabel(group)} up`" @click="reorder('reorder_groups', groups.map(groupId), groupIndex, -1)"><span class="lucide-arrow-up" aria-hidden="true" /></button>
                <button type="button" :disabled="groupIndex === groups.length - 1 || isSaving" :aria-label="`Move ${groupLabel(group)} down`" @click="reorder('reorder_groups', groups.map(groupId), groupIndex, 1)"><span class="lucide-arrow-down" aria-hidden="true" /></button>
                <button type="button" :aria-label="`Edit ${groupLabel(group)}`" @click="openGroupForm(group)"><span class="lucide-pencil" aria-hidden="true" /></button>
                <button type="button" role="switch" :aria-checked="asBool(group.enabled)" :aria-label="`${asBool(group.enabled) ? 'Disable' : 'Enable'} ${groupLabel(group)}`" @click="toggleGroup(group)"><span :class="['ot-switch', { on: asBool(group.enabled) }]" aria-hidden="true" /></button>
              </div>
            </header>
            <p v-if="group.instructions" class="ot-group-instructions">{{ group.instructions }}</p>
            <div class="ot-table-shell">
              <table class="ot-table ot-field-table">
                <thead><tr><th>Position</th><th>Field</th><th>Type</th><th>Source</th><th>Rules</th><th>Enabled</th><th aria-label="Actions"></th></tr></thead>
                <tbody>
                  <tr v-for="(field, fieldIndex) in [...(group.fields ?? [])].sort(byOrder)" :key="fieldId(field)">
                    <td>{{ groupIndex + 1 }}.{{ fieldIndex + 1 }}</td>
                    <td><strong class="ot-cell-primary">{{ fieldLabel(field) }}</strong><code>{{ field.field_key }}</code></td>
                    <td>{{ field.data_type || 'Data' }}</td><td>{{ field.source_type || 'Manual' }}</td>
                    <td><span v-if="field.required" class="ot-rule-chip">Required</span><span v-if="field.unique_identifier" class="ot-rule-chip">Unique</span><span v-if="!field.required && !field.unique_identifier" class="ot-cell-secondary">None</span></td>
                    <td><span :class="['ot-availability', { off: !asBool(field.enabled) }]">{{ asBool(field.enabled) ? 'On' : 'Off' }}</span></td>
                    <td><div v-if="canEdit" class="ot-row-actions"><button type="button" :disabled="fieldIndex === 0 || isSaving" :aria-label="`Move ${fieldLabel(field)} up`" @click="reorder('reorder_fields', [...group.fields].sort(byOrder).map(fieldId), fieldIndex, -1, { group_id: groupId(group) })"><span class="lucide-arrow-up" aria-hidden="true" /></button><button type="button" :disabled="fieldIndex === group.fields.length - 1 || isSaving" :aria-label="`Move ${fieldLabel(field)} down`" @click="reorder('reorder_fields', [...group.fields].sort(byOrder).map(fieldId), fieldIndex, 1, { group_id: groupId(group) })"><span class="lucide-arrow-down" aria-hidden="true" /></button><button type="button" :aria-label="`Edit ${fieldLabel(field)}`" @click="openFieldForm(group, field)"><span class="lucide-pencil" aria-hidden="true" /></button><button type="button" role="switch" :aria-checked="asBool(field.enabled)" :aria-label="`${asBool(field.enabled) ? 'Disable' : 'Enable'} ${fieldLabel(field)}`" @click="toggleField(group, field)"><span :class="['ot-switch', { on: asBool(field.enabled) }]" aria-hidden="true" /></button></div></td>
                  </tr>
                  <tr v-if="!group.fields?.length"><td colspan="7" class="ot-inline-empty">No fields in this group yet.</td></tr>
                </tbody>
              </table>
            </div>
            <footer v-if="canEdit"><button type="button" @click="openFieldForm(group)"><span class="lucide-plus" aria-hidden="true" />New data field</button></footer>
          </article>
        </div>
        <div v-else class="ot-friendly-empty"><span class="lucide-panels-top-left" aria-hidden="true" /><strong>No groups or fields yet</strong><p>Start with one logical section, then add the data fields operators need.</p><UiButton v-if="canEdit" variant="outline" icon-left="lucide-plus" @click="openGroupForm()">Create first group</UiButton></div>
      </section>

      <section v-else-if="activeTab === 'statuses'" id="offer-type-panel-statuses" class="panel ot-config-panel" role="tabpanel" aria-labelledby="offer-type-tab-statuses" tabindex="-1">
        <div class="ot-panel-heading"><div><p class="eyebrow">Runtime lifecycle</p><h2>Statuses & actions</h2><p>Control editing, validation, and permitted transitions for Offers.</p></div><UiButton v-if="canEdit" theme="blue" variant="solid" icon-left="lucide-plus" @click="openStatusForm()">New status</UiButton></div>

        <form v-if="formMode === 'status'" ref="formRef" class="ot-inline-form ot-inline-form--embedded" @submit.prevent="saveStatus">
          <div class="ot-inline-heading"><div><p class="eyebrow">{{ editingId ? 'Update status' : 'New status' }}</p><h3>Lifecycle policy</h3></div><button type="button" aria-label="Close status form" @click="closeForm"><span class="lucide-x" aria-hidden="true" /></button></div>
          <div v-if="formError" class="ot-inline-error" role="alert">{{ formError }}</div>
          <div class="ot-form-grid"><label><span>Status name <em>Required</em></span><input v-model="statusDraft.status_name" required placeholder="Draft" /></label><label><span>Status group</span><input v-model="statusDraft.status_group" placeholder="Authoring" /></label><label><span>Color</span><input v-model="statusDraft.color" type="color" /></label><label><span>Allowed roles</span><input v-model="statusDraft.allowed_roles" placeholder="Everyone, Offer Editor" /><small>Comma-separated Frappe roles.</small></label><label class="ot-check"><input v-model="statusDraft.is_default" type="checkbox" /><span>Default for new Offers</span></label><label class="ot-check"><input v-model="statusDraft.offers_editable" type="checkbox" /><span>Offers editable in this status</span></label><label class="ot-check"><input v-model="statusDraft.validate_required_fields" type="checkbox" /><span>Validate required fields on entry</span></label></div>
          <div class="ot-form-actions"><UiButton variant="ghost" @click="closeForm">Cancel</UiButton><UiButton type="submit" theme="blue" variant="solid" icon-left="lucide-save" :loading="isSaving">Save status</UiButton></div>
        </form>

        <form v-if="formMode === 'action'" ref="formRef" class="ot-inline-form ot-inline-form--embedded" @submit.prevent="saveAction">
          <div class="ot-inline-heading"><div><p class="eyebrow">Transition action</p><h3>Add an action from {{ statuses.find((status) => statusId(status) === parentId)?.status_name }}</h3></div><button type="button" aria-label="Close action form" @click="closeForm"><span class="lucide-x" aria-hidden="true" /></button></div>
          <div v-if="formError" class="ot-inline-error" role="alert">{{ formError }}</div>
          <div class="ot-form-grid"><label><span>Action label <em>Required</em></span><input v-model="actionDraft.label" required placeholder="Submit for approval" @blur="deriveActionCode" /></label><label><span>Action code <em>Required</em></span><input v-model="actionDraft.action_code" required placeholder="submit_for_approval" /></label><label><span>Target status <em>Required</em></span><select v-model="actionDraft.target_status" required><option value="">Choose a status</option><option v-for="status in statuses.filter((item) => statusId(item) !== parentId)" :key="statusId(status)" :value="statusId(status)">{{ status.status_name }}</option></select></label><label><span>Allowed roles</span><input v-model="actionDraft.allowed_roles" /></label><label><span>Confirmation text</span><textarea v-model="actionDraft.confirmation_text" rows="2" placeholder="Optional confirmation shown before transition." /></label><label class="ot-check"><input v-model="actionDraft.validate_required_fields" type="checkbox" /><span>Require complete valid metadata</span></label></div>
          <div class="ot-form-actions"><UiButton variant="ghost" @click="closeForm">Cancel</UiButton><UiButton type="submit" theme="blue" variant="solid" icon-left="lucide-save" :loading="isSaving">Add action</UiButton></div>
        </form>

        <div class="ot-table-shell">
          <table class="ot-table ot-status-table"><thead><tr><th>Status</th><th>Group</th><th>Allowed roles</th><th>Offers editable</th><th>Default</th><th>Enabled</th><th>Actions</th><th aria-label="Manage"></th></tr></thead><tbody>
            <tr v-for="(status, index) in statuses" :key="statusId(status)"><td><span class="ot-status-name"><i :style="{ backgroundColor: status.color || '#d9ebe5' }" aria-hidden="true" /><strong>{{ status.status_name }}</strong></span></td><td>{{ status.status_group || '—' }}</td><td>{{ Array.isArray(status.allowed_roles) ? status.allowed_roles.join(', ') : status.allowed_roles || 'Everyone' }}</td><td>{{ asBool(status.offers_editable ?? status.editable) ? 'Yes' : 'No' }}</td><td><button class="ot-radio" type="button" role="radio" :aria-checked="asBool(status.is_default ?? status.default)" :aria-label="`Make ${status.status_name} the default status`" :disabled="!canEdit || isSaving" @click="makeDefaultStatus(status)"><span :class="{ selected: asBool(status.is_default ?? status.default) }" aria-hidden="true" /></button></td><td><span :class="['ot-availability', { off: !asBool(status.enabled) }]">{{ asBool(status.enabled) ? 'Enabled' : 'Disabled' }}</span></td><td><span v-if="status.actions?.length" class="ot-action-summary">{{ status.actions.length }} configured</span><span v-else class="ot-cell-secondary">None</span></td><td><div v-if="canEdit" class="ot-row-actions"><button type="button" :disabled="index === 0 || isSaving" :aria-label="`Move ${status.status_name} up`" @click="reorder('reorder_statuses', statuses.map(statusId), index, -1)"><span class="lucide-arrow-up" aria-hidden="true" /></button><button type="button" :disabled="index === statuses.length - 1 || isSaving" :aria-label="`Move ${status.status_name} down`" @click="reorder('reorder_statuses', statuses.map(statusId), index, 1)"><span class="lucide-arrow-down" aria-hidden="true" /></button><button type="button" :aria-label="`Add action from ${status.status_name}`" @click="openActionForm(status)"><span class="lucide-git-branch-plus" aria-hidden="true" /></button><button type="button" :aria-label="`Edit ${status.status_name}`" @click="openStatusForm(status)"><span class="lucide-pencil" aria-hidden="true" /></button><button type="button" role="switch" :aria-checked="asBool(status.enabled)" :aria-label="`${asBool(status.enabled) ? 'Disable' : 'Enable'} ${status.status_name}`" @click="toggleStatus(status)"><span :class="['ot-switch', { on: asBool(status.enabled) }]" aria-hidden="true" /></button></div></td></tr>
            <tr v-if="!statuses.length"><td colspan="8" class="ot-inline-empty">No statuses configured. Add one default status before publishing.</td></tr>
          </tbody></table>
        </div>
      </section>

      <section v-else-if="activeTab === 'mappings'" id="offer-type-panel-mappings" class="panel ot-config-panel" role="tabpanel" aria-labelledby="offer-type-tab-mappings" tabindex="-1">
        <div class="ot-panel-heading"><div><p class="eyebrow">Outbound shape</p><h2>Mappings & export profiles</h2><p>Map stable source fields to approved downstream payloads.</p></div><UiButton v-if="canEdit" theme="blue" variant="solid" icon-left="lucide-plus" @click="openMappingForm()">New mapping</UiButton></div>
        <form v-if="formMode === 'mapping'" ref="formRef" class="ot-inline-form ot-inline-form--embedded" @submit.prevent="saveMapping"><div class="ot-inline-heading"><div><p class="eyebrow">{{ editingId ? 'Update mapping' : 'New mapping' }}</p><h3>Source to target</h3></div><button type="button" aria-label="Close mapping form" @click="closeForm"><span class="lucide-x" aria-hidden="true" /></button></div><div v-if="formError" class="ot-inline-error" role="alert">{{ formError }}</div><div class="ot-form-grid"><label><span>Mapping name <em>Required</em></span><input v-model="mappingDraft.mapping_name" required placeholder="Fulfillment offer export" /></label><label><span>Export profile</span><input v-model="mappingDraft.export_profile" placeholder="Standard Offer JSON" /></label><label><span>Target system</span><select v-model="mappingDraft.target_system"><option v-for="target in exportTargets" :key="target">{{ target }}</option></select></label><label><span>Source group</span><select v-model="mappingDraft.source_group_key"><option value="">Choose a group</option><option v-for="group in groups" :key="groupId(group)" :value="group.database_name">{{ groupLabel(group) }}</option></select></label><label><span>Source field</span><input v-model="mappingDraft.source_field_key" placeholder="Offer_Name" /></label><label><span>Target path <em>Required</em></span><input v-model="mappingDraft.target_path" required placeholder="offer.name" /></label></div><div class="ot-form-actions"><UiButton variant="ghost" @click="closeForm">Cancel</UiButton><UiButton type="submit" theme="blue" variant="solid" icon-left="lucide-save" :loading="isSaving">Save mapping</UiButton></div></form>
        <div v-if="mappings.length" class="ot-card-grid"><article v-for="mapping in mappings" :key="mappingId(mapping)" class="ot-entity-card"><div class="ot-entity-icon"><span class="lucide-git-compare-arrows" aria-hidden="true" /></div><div class="ot-entity-main"><h3>{{ mappingLabel(mapping) }}</h3><p>{{ mapping.export_profile || mapping.target_system || 'Export profile not assigned' }}</p><dl><div><dt>Source</dt><dd><code>{{ mapping.source_group_key || 'group' }}.{{ mapping.source_field_key || 'field' }}</code></dd></div><div><dt>Target</dt><dd><code>{{ mapping.target_path || 'Not configured' }}</code></dd></div></dl></div><span :class="['ot-availability', { off: !asBool(mapping.enabled) }]">{{ asBool(mapping.enabled) ? 'Enabled' : 'Disabled' }}</span><button v-if="canEdit" class="ot-card-action" type="button" :aria-label="`Edit ${mappingLabel(mapping)}`" @click="openMappingForm(mapping)"><span class="lucide-pencil" aria-hidden="true" /></button></article></div>
        <div v-else class="ot-friendly-empty"><span class="lucide-git-compare-arrows" aria-hidden="true" /><strong>No mappings configured</strong><p>Add a profile only when this Offer Type must produce a governed downstream payload.</p><UiButton v-if="canEdit" variant="outline" icon-left="lucide-plus" @click="openMappingForm()">Create first mapping</UiButton></div>
      </section>

      <section v-else-if="activeTab === 'connections'" id="offer-type-panel-connections" class="panel ot-config-panel" role="tabpanel" aria-labelledby="offer-type-tab-connections" tabindex="-1">
        <div class="ot-panel-heading"><div><p class="eyebrow">Related records</p><h2>Connections</h2><p>Define permission-aware relationships that fields and widgets can reuse.</p></div><UiButton v-if="canEdit" theme="blue" variant="solid" icon-left="lucide-plus" @click="openConnectionForm()">New connection</UiButton></div>
        <form v-if="formMode === 'connection'" ref="formRef" class="ot-inline-form ot-inline-form--embedded" @submit.prevent="saveConnection"><div class="ot-inline-heading"><div><p class="eyebrow">{{ editingId ? 'Update connection' : 'New connection' }}</p><h3>Relationship details</h3></div><button type="button" aria-label="Close connection form" @click="closeForm"><span class="lucide-x" aria-hidden="true" /></button></div><div v-if="formError" class="ot-inline-error" role="alert">{{ formError }}</div><div class="ot-form-grid"><label><span>Connection name <em>Required</em></span><input v-model="connectionDraft.display_name" required placeholder="Base offer" @blur="deriveConnectionCode" /></label><label><span>Connection code <em>Required</em></span><input v-model="connectionDraft.code" required placeholder="Base_Offer" :readonly="Boolean(editingId)" /></label><label><span>Target object kind</span><select v-model="connectionDraft.target_object_kind"><option>Offer</option><option>Product</option><option>Program</option><option>DocType</option></select></label><label><span>Target DocType</span><input v-model="connectionDraft.target_doctype" placeholder="BankOffer" /></label><label><span>Cardinality</span><select v-model="connectionDraft.cardinality"><option>One</option><option>Many</option></select></label></div><div class="ot-form-actions"><UiButton variant="ghost" @click="closeForm">Cancel</UiButton><UiButton type="submit" theme="blue" variant="solid" icon-left="lucide-save" :loading="isSaving">Save connection</UiButton></div></form>
        <div class="ot-table-shell"><table class="ot-table ot-connection-table"><thead><tr><th>Order</th><th>Connection</th><th>Target</th><th>Cardinality</th><th>Enabled</th><th aria-label="Manage"></th></tr></thead><tbody><tr v-for="(connection, index) in connections" :key="connectionId(connection)"><td>{{ index + 1 }}</td><td><strong class="ot-cell-primary">{{ connectionLabel(connection) }}</strong><code>{{ connection.code || connectionId(connection) }}</code></td><td>{{ connection.business_object_name || connection.target_doctype || connection.target_object_kind || 'Not configured' }}</td><td>{{ connection.cardinality || 'Many' }}</td><td><span :class="['ot-availability', { off: !asBool(connection.enabled) }]">{{ asBool(connection.enabled) ? 'Enabled' : 'Disabled' }}</span></td><td><div v-if="canEdit" class="ot-row-actions"><button type="button" :disabled="index === 0 || isSaving" :aria-label="`Move ${connectionLabel(connection)} up`" @click="reorder('reorder_connections', connections.map(connectionId), index, -1)"><span class="lucide-arrow-up" aria-hidden="true" /></button><button type="button" :disabled="index === connections.length - 1 || isSaving" :aria-label="`Move ${connectionLabel(connection)} down`" @click="reorder('reorder_connections', connections.map(connectionId), index, 1)"><span class="lucide-arrow-down" aria-hidden="true" /></button><button type="button" :aria-label="`Edit ${connectionLabel(connection)}`" @click="openConnectionForm(connection)"><span class="lucide-pencil" aria-hidden="true" /></button><button type="button" role="switch" :aria-checked="asBool(connection.enabled)" :aria-label="`${asBool(connection.enabled) ? 'Disable' : 'Enable'} ${connectionLabel(connection)}`" @click="toggleConnection(connection)"><span :class="['ot-switch', { on: asBool(connection.enabled) }]" aria-hidden="true" /></button></div></td></tr><tr v-if="!connections.length"><td colspan="6" class="ot-inline-empty">No connections configured for this Offer Type.</td></tr></tbody></table></div>
      </section>

      <section v-else id="offer-type-panel-widgets" class="panel ot-config-panel" role="tabpanel" aria-labelledby="offer-type-tab-widgets" tabindex="-1">
        <div class="ot-panel-heading"><div><p class="eyebrow">Runtime workspace</p><h2>Widgets</h2><p>Choose the installed tools operators see beside Offer metadata.</p></div></div>
        <div class="ot-widget-list"><article v-for="(widget, index) in widgetRows" :key="widget.registry_key"><div class="ot-widget-icon"><span :class="widget.registry_key === 'files' ? 'lucide-paperclip' : widget.registry_key === 'notes_comments' ? 'lucide-message-square-text' : 'lucide-link-2'" aria-hidden="true" /></div><div><h3>{{ widget.display_name }}</h3><p>{{ widget.description || 'Installed widget provided by the server registry.' }}</p><code>{{ widget.registry_key }}</code></div><span :class="['ot-availability', { off: !asBool(widget.enabled) }]">{{ asBool(widget.enabled) ? 'Enabled' : 'Disabled' }}</span><div v-if="canEdit" class="ot-row-actions"><button type="button" :disabled="index === 0 || isSaving" :aria-label="`Move ${widget.display_name} up`" @click="reorderWidgets(index, -1)"><span class="lucide-arrow-up" aria-hidden="true" /></button><button type="button" :disabled="index === widgetRows.length - 1 || isSaving" :aria-label="`Move ${widget.display_name} down`" @click="reorderWidgets(index, 1)"><span class="lucide-arrow-down" aria-hidden="true" /></button><button type="button" role="switch" :aria-checked="asBool(widget.enabled)" :aria-label="`${asBool(widget.enabled) ? 'Disable' : 'Enable'} ${widget.display_name}`" @click="toggleWidget(widget)"><span :class="['ot-switch', { on: asBool(widget.enabled) }]" aria-hidden="true" /></button></div></article></div>
      </section>
    </template>
  </section>
</template>

<style scoped>
.offer-type-workspace { display: grid; min-width: 0; gap: 20px; }
.ot-page-heading, .ot-editor-title, .ot-editor-actions, .ot-toolbar, .ot-toolbar > div, .ot-panel-heading, .ot-inline-heading, .ot-form-actions, .ot-alert, .ot-readonly-notice, .ot-validation > div { display: flex; align-items: center; justify-content: space-between; gap: 16px; }
.ot-page-heading { align-items: flex-end; }
.ot-page-heading > div, .ot-editor-title > div, .ot-panel-heading > div { min-width: 0; }
.ot-page-heading h1, .ot-editor-heading h1 { margin-top: 3px; }
.ot-page-heading p:last-child, .ot-panel-heading p:last-child { max-width: 72ch; margin-top: 7px; color: var(--muted); font-size: 14px; }
.ot-back { display: inline-flex; width: fit-content; min-height: 40px; align-items: center; gap: 7px; padding: 4px 2px; border: 0; color: var(--muted-strong); background: transparent; font-size: 13px; font-weight: 700; }
.ot-back:hover { color: var(--blue); }
.ot-back > span { width: 17px; height: 17px; }
.ot-alert { align-items: flex-start; padding: 13px 15px; border: 1px solid; border-radius: 8px; }
.ot-alert strong, .ot-alert p { display: block; }
.ot-alert p { margin-top: 2px; font-size: 13px; }
.ot-alert--error { border-color: var(--danger-line); color: var(--red); background: var(--danger-surface); }
.ot-alert--success { justify-content: flex-start; border-color: #b9ddc7; color: var(--green); background: var(--success-surface); }
.ot-alert--success > span { width: 19px; height: 19px; flex: 0 0 auto; }
.ot-list-panel, .ot-config-panel { overflow: hidden; }
.ot-toolbar { align-items: flex-end; padding: 18px 20px 14px; }
.ot-toolbar > div { justify-content: flex-start; align-items: baseline; }
.ot-toolbar > div span { color: var(--muted); font-size: 13px; }
.ot-search { display: grid; width: min(100%, 370px); gap: 5px; color: var(--ink); font-size: 12px; font-weight: 700; }
.ot-input-icon { position: relative; display: block; }
.ot-input-icon > span { position: absolute; top: 12px; left: 11px; width: 17px; height: 17px; color: var(--muted); }
.ot-search input { width: 100%; min-height: 44px; padding: 9px 11px 9px 38px; border: 1px solid var(--line-strong); border-radius: 6px; color: var(--ink); background: var(--panel); }
.ot-filters { display: flex; gap: 4px; padding: 0 20px 14px; overflow-x: auto; }
.ot-filters button { min-height: 36px; padding: 5px 11px; border: 1px solid transparent; border-radius: 6px; color: var(--muted); background: transparent; font-size: 13px; font-weight: 600; }
.ot-filters button:hover { color: var(--ink); background: var(--panel-soft); }
.ot-filters button.active { border-color: #b5d6d7; color: #0b5d63; background: var(--selected-surface); }
.ot-table-shell { max-width: 100%; overflow-x: auto; border-top: 1px solid var(--line); }
.ot-table { width: 100%; border-collapse: collapse; }
.ot-type-table { min-width: 1030px; }
.ot-field-table { min-width: 900px; }
.ot-status-table { min-width: 1080px; }
.ot-connection-table { min-width: 820px; }
.ot-table th, .ot-table td { padding: 12px 15px; border-bottom: 1px solid var(--line); text-align: left; vertical-align: middle; }
.ot-table th { color: var(--muted); background: var(--panel-soft); font-size: 11px; font-weight: 700; letter-spacing: .05em; text-transform: uppercase; }
.ot-table tbody tr:last-child td { border-bottom: 0; }
.ot-table tbody tr:hover { background: #fbfcfc; }
.ot-record-link { min-height: 44px; padding: 3px 0; border: 0; color: var(--blue); background: transparent; text-align: left; }
.ot-record-link strong, .ot-record-link span, .ot-cell-primary, .ot-cell-secondary { display: block; }
.ot-record-link strong { font-size: 14px; }
.ot-record-link span, .ot-cell-secondary { margin-top: 2px; color: var(--muted); font-size: 12px; }
.ot-record-link:hover strong { color: var(--blue-dark); text-decoration: underline; text-underline-offset: 3px; }
.ot-cell-primary { color: var(--muted-strong); font-size: 13px; }
.ot-icon-button, .ot-row-actions > button, .ot-inline-heading > button, .ot-card-action { display: grid; width: 40px; height: 40px; place-items: center; border: 0; border-radius: 6px; color: var(--muted); background: transparent; }
.ot-icon-button:hover, .ot-row-actions > button:hover, .ot-inline-heading > button:hover, .ot-card-action:hover { color: var(--blue); background: var(--panel-soft); }
.ot-icon-button span, .ot-row-actions > button > span:not(.ot-switch), .ot-inline-heading > button span, .ot-card-action span { width: 17px; height: 17px; }
.ot-state, .ot-availability, .ot-rule-chip, .ot-action-summary { display: inline-flex; width: fit-content; min-height: 26px; align-items: center; padding: 3px 8px; border: 1px solid; border-radius: 999px; font-size: 11px; font-weight: 700; white-space: nowrap; }
.ot-state--draft { border-color: #d5dbe0; color: var(--muted-strong); background: var(--panel-soft); }
.ot-state--published { border-color: #b9ddc7; color: var(--green); background: var(--success-surface); }
.ot-state--retired { border-color: #d9c9c7; color: #76504b; background: #f7f2f1; }
.ot-availability { border-color: #b9ddc7; color: var(--green); background: var(--success-surface); }
.ot-availability.off { border-color: #d5dbe0; color: var(--muted); background: var(--panel-soft); }
.ot-rule-chip, .ot-action-summary { margin: 2px 4px 2px 0; border-color: #c8dcdd; color: #0b646a; background: #f0f8f8; }
.ot-empty { height: 270px; color: var(--muted); text-align: center !important; }
.ot-empty > span:not(.metadata-spinner) { display: block; width: 31px; height: 31px; margin: 0 auto 7px; color: var(--nav-active); }
.ot-empty strong, .ot-empty p { display: block; }
.ot-empty p { margin-top: 3px; }
.ot-empty button { min-height: 40px; margin-top: 8px; border: 0; color: var(--blue); background: transparent; font-weight: 700; text-decoration: underline; text-underline-offset: 3px; }
.ot-create-layout { display: grid; grid-template-columns: minmax(0, 1fr) minmax(300px, .58fr); gap: 18px; align-items: start; }
.ot-form { display: grid; gap: 20px; padding: 24px; }
.ot-section-heading { display: grid; grid-template-columns: 34px minmax(0, 1fr); gap: 12px; padding-bottom: 18px; border-bottom: 1px solid var(--line); }
.ot-section-heading > span { display: grid; width: 34px; height: 34px; place-items: center; border-radius: 999px; color: #fff; background: var(--nav-active); font-size: 13px; font-weight: 700; }
.ot-section-heading p, .ot-inline-heading p { margin-top: 3px; color: var(--muted); font-size: 13px; }
.ot-form-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 16px; }
.ot-form-grid label:not(.ot-check) { display: grid; min-width: 0; align-content: start; gap: 6px; color: var(--ink); font-size: 13px; font-weight: 700; }
.ot-form-grid label > span em { margin-left: 3px; color: var(--red); font-size: 10px; font-style: normal; letter-spacing: .04em; text-transform: uppercase; }
.ot-form-grid input:not([type="checkbox"]), .ot-form-grid select, .ot-form-grid textarea { width: 100%; min-height: 44px; padding: 9px 10px; border: 1px solid var(--line-strong); border-radius: 6px; color: var(--ink); background: var(--panel); font-weight: 400; }
.ot-form-grid input[type="color"] { width: 72px; padding: 4px; }
.ot-form-grid textarea { resize: vertical; }
.ot-form-grid input[readonly] { border-color: var(--line); color: var(--muted); background: var(--panel-soft); }
.ot-form-grid label small { color: var(--muted); font-size: 11px; font-weight: 400; }
.ot-check { display: flex; min-height: 44px; align-items: center; gap: 9px; align-self: end; color: var(--muted-strong); font-size: 13px; font-weight: 600; }
.ot-check input { width: 18px; height: 18px; }
.ot-form-actions { justify-content: flex-end; padding-top: 17px; border-top: 1px solid var(--line); }
.ot-guidance-card { display: grid; gap: 18px; padding: 24px; }
.ot-guidance-card > span { width: 35px; height: 35px; color: var(--nav-active); }
.ot-guidance-card h2 { margin-top: 3px; }
.ot-guidance-card ol { display: grid; gap: 0; margin: 0; padding: 0; list-style: none; counter-reset: steps; }
.ot-guidance-card li { position: relative; display: grid; grid-template-columns: 27px minmax(0, 1fr); gap: 10px; padding-bottom: 18px; counter-increment: steps; }
.ot-guidance-card li::before { display: grid; width: 27px; height: 27px; place-items: center; border: 1px solid #b5d6d7; border-radius: 999px; color: var(--nav-active); background: var(--selected-surface); font-size: 11px; font-weight: 700; content: counter(steps); }
.ot-guidance-card li:not(:last-child)::after { position: absolute; top: 27px; bottom: 0; left: 13px; width: 1px; background: var(--line); content: ""; }
.ot-guidance-card li strong, .ot-guidance-card li span { display: block; }
.ot-guidance-card li strong { margin-top: 2px; font-size: 13px; }
.ot-guidance-card li span { margin-top: 2px; color: var(--muted); font-size: 12px; }
.ot-editor-heading { display: grid; gap: 9px; }
.ot-editor-title { justify-content: flex-start; }
.ot-editor-meta { display: flex; flex-wrap: wrap; align-items: center; gap: 7px 12px; color: var(--muted); font-size: 12px; }
.ot-editor-actions { justify-content: flex-start; flex-wrap: wrap; margin-top: 5px; }
.ot-readonly-notice { justify-content: flex-start; padding: 11px 13px; border: 1px solid #d9dfe3; border-radius: 8px; color: var(--muted-strong); background: var(--panel-soft); font-size: 13px; }
.ot-readonly-notice > span { width: 18px; height: 18px; flex: 0 0 auto; }
.ot-inline-form { padding: 20px; }
.ot-inline-form > form, form.ot-inline-form { display: grid; gap: 17px; }
.ot-inline-form--embedded { margin: 0 20px 20px; border: 1px solid #b8d5d6; border-radius: 8px; background: #f7fbfb; }
.ot-inline-heading { padding-bottom: 13px; border-bottom: 1px solid var(--line); }
.ot-inline-heading > div { min-width: 0; }
.ot-inline-error { padding: 10px 12px; border: 1px solid var(--danger-line); border-radius: 6px; color: var(--red); background: var(--danger-surface); font-size: 13px; }
.ot-validation { padding: 17px 19px; }
.ot-validation > div { justify-content: flex-start; }
.ot-validation > div > span { width: 25px; height: 25px; color: var(--nav-active); }
.ot-validation p { margin-top: 2px; color: var(--muted); font-size: 13px; }
.ot-validation ul { display: grid; gap: 7px; margin: 14px 0 0; padding: 13px 14px 13px 32px; border: 1px solid var(--danger-line); border-radius: 7px; color: var(--red); background: var(--danger-surface); font-size: 13px; }
.ot-validation .ot-warnings { border-color: #ead89f; color: #795700; background: var(--review-surface); }
.ot-tabs-shell { max-width: 100%; overflow-x: auto; border-bottom: 1px solid var(--line-strong); }
.ot-tabs { display: flex; min-width: max-content; gap: 4px; }
.ot-tabs button { position: relative; display: flex; min-height: 48px; align-items: center; gap: 8px; padding: 7px 11px; border: 0; color: var(--muted); background: transparent; font-size: 13px; font-weight: 600; }
.ot-tabs button:hover { color: var(--ink); background: rgb(255 255 255 / 52%); }
.ot-tabs button.active { color: var(--ink); }
.ot-tabs button.active::after { position: absolute; right: 7px; bottom: -1px; left: 7px; height: 3px; border-radius: 3px 3px 0 0; background: var(--nav); content: ""; }
.ot-tabs button > span:first-child { width: 17px; height: 17px; }
.ot-tabs button small { min-width: 22px; padding: 1px 6px; border-radius: 999px; color: var(--muted); background: #e7ecef; font-size: 10px; text-align: center; }
.ot-config-panel { min-width: 0; }
.ot-panel-heading { align-items: flex-end; padding: 20px; border-bottom: 1px solid var(--line); }
.ot-group-list { display: grid; gap: 15px; padding: 20px; }
.ot-group-card { overflow: hidden; border: 1px solid var(--line); border-radius: 9px; background: var(--panel); }
.ot-group-card > header { display: grid; grid-template-columns: 8px minmax(0, 1fr) auto auto; gap: 13px; align-items: center; padding: 14px 15px; background: var(--panel-soft); }
.ot-color { width: 8px; height: 40px; border-radius: 999px; }
.ot-group-card h3 { font-size: 15px; }
.ot-group-card header p { display: flex; flex-wrap: wrap; gap: 5px 11px; align-items: center; margin-top: 3px; color: var(--muted); font-size: 11px; }
.ot-group-instructions { padding: 11px 15px; border-top: 1px solid var(--line); color: var(--muted); font-size: 12px; }
.ot-row-actions { display: flex; align-items: center; gap: 1px; }
.ot-row-actions > button:disabled { opacity: .35; }
.ot-switch { position: relative; display: block; width: 34px; height: 19px; border-radius: 999px; background: #8b96a3; }
.ot-switch::after { position: absolute; top: 3px; left: 3px; width: 13px; height: 13px; border-radius: 999px; background: #fff; box-shadow: 0 1px 2px rgb(0 0 0 / 18%); content: ""; transition: transform 130ms ease; }
.ot-switch.on { background: var(--nav-active); }
.ot-switch.on::after { transform: translateX(15px); }
.ot-group-card footer { display: flex; justify-content: flex-end; padding: 8px 13px; border-top: 1px solid var(--line); }
.ot-group-card footer button { display: inline-flex; min-height: 40px; align-items: center; gap: 7px; padding: 5px 8px; border: 0; color: var(--blue); background: transparent; font-size: 13px; font-weight: 700; }
.ot-group-card footer button span { width: 15px; height: 15px; }
.ot-inline-empty { height: 88px; color: var(--muted); text-align: center !important; }
.ot-friendly-empty { display: grid; min-height: 300px; place-items: center; align-content: center; gap: 5px; padding: 28px; color: var(--muted); text-align: center; }
.ot-friendly-empty > span { width: 32px; height: 32px; margin-bottom: 6px; color: var(--nav-active); }
.ot-friendly-empty strong { color: var(--ink); }
.ot-friendly-empty p { max-width: 54ch; margin-bottom: 8px; }
.ot-status-name { display: flex; align-items: center; gap: 8px; }
.ot-status-name i { width: 15px; height: 15px; border: 1px solid rgb(0 0 0 / 8%); border-radius: 4px; }
.ot-radio { display: grid; width: 40px; height: 40px; place-items: center; border: 0; background: transparent; }
.ot-radio span { display: grid; width: 19px; height: 19px; place-items: center; border: 2px solid #7d8790; border-radius: 999px; }
.ot-radio span.selected { border-color: var(--nav-active); }
.ot-radio span.selected::after { width: 9px; height: 9px; border-radius: 999px; background: var(--nav-active); content: ""; }
.ot-card-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px; padding: 20px; }
.ot-entity-card { display: grid; min-width: 0; grid-template-columns: 42px minmax(0, 1fr) auto 40px; gap: 12px; align-items: start; padding: 16px; border: 1px solid var(--line); border-radius: 8px; background: var(--panel); }
.ot-entity-icon, .ot-widget-icon { display: grid; width: 42px; height: 42px; place-items: center; border-radius: 8px; color: var(--nav-active); background: var(--selected-surface); }
.ot-entity-icon span, .ot-widget-icon span { width: 20px; height: 20px; }
.ot-entity-main { min-width: 0; }
.ot-entity-main > p { margin-top: 2px; color: var(--muted); font-size: 12px; }
.ot-entity-main dl { display: grid; gap: 7px; margin: 13px 0 0; }
.ot-entity-main dl div { display: grid; grid-template-columns: 68px minmax(0, 1fr); gap: 8px; align-items: center; }
.ot-entity-main dt { color: var(--muted); font-size: 11px; }
.ot-entity-main dd { min-width: 0; margin: 0; overflow-wrap: anywhere; }
.ot-widget-list { display: grid; }
.ot-widget-list article { display: grid; grid-template-columns: 44px minmax(0, 1fr) auto auto; gap: 14px; align-items: center; padding: 15px 20px; border-bottom: 1px solid var(--line); }
.ot-widget-list article:last-child { border-bottom: 0; }
.ot-widget-list article h3 { font-size: 14px; }
.ot-widget-list article p { margin: 2px 0 7px; color: var(--muted); font-size: 12px; }

@media (max-width: 1080px) {
  .ot-create-layout { grid-template-columns: 1fr; }
  .ot-card-grid { grid-template-columns: 1fr; }
}

@media (max-width: 720px) {
  .ot-page-heading, .ot-toolbar, .ot-panel-heading, .ot-alert { align-items: stretch; flex-direction: column; }
  .ot-page-heading button, .ot-panel-heading > button, .ot-alert button { width: 100%; }
  .ot-search { width: 100%; }
  .ot-form-grid { grid-template-columns: 1fr; }
  .ot-form-actions { align-items: stretch; flex-direction: column-reverse; }
  .ot-form-actions button { width: 100%; }
  .ot-editor-actions { align-items: stretch; }
  .ot-editor-actions button { flex: 1 1 auto; }
  .ot-group-card > header { grid-template-columns: 8px minmax(0, 1fr) auto; }
  .ot-group-card > header .ot-row-actions { grid-column: 2 / -1; justify-content: flex-end; }
  .ot-entity-card { grid-template-columns: 42px minmax(0, 1fr) auto; }
  .ot-card-action { grid-column: 3; }
  .ot-widget-list article { grid-template-columns: 44px minmax(0, 1fr) auto; }
  .ot-widget-list article .ot-row-actions { grid-column: 2 / -1; justify-content: flex-end; }
}

@media (max-width: 420px) {
  .ot-form, .ot-guidance-card { padding: 18px; }
  .ot-inline-form--embedded { margin-inline: 12px; }
  .ot-group-list, .ot-card-grid { padding: 12px; }
  .ot-editor-title { align-items: flex-start; flex-direction: column; }
  .ot-entity-card { grid-template-columns: 42px minmax(0, 1fr); }
  .ot-entity-card > .ot-availability, .ot-entity-card > .ot-card-action { grid-column: 2; }
}
</style>
