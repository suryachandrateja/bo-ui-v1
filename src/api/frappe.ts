const apiBase = import.meta.env.VITE_FRAPPE_API_BASE ?? '/api'
const methodNamespace = (import.meta.env.VITE_FRAPPE_METHOD_NAMESPACE ?? 'banking_dashboard.api').replace(/\.$/, '')
const objectTypeMethodNamespace = (
  import.meta.env.VITE_FRAPPE_OBJECT_TYPE_METHOD_NAMESPACE ?? 'banking_dashboard.object_type_api'
).replace(/\.$/, '')
const frappePageBase = apiBase.replace(/\/api\/?$/, '')
let csrfToken = ''

export type ObjectKind = 'Offer' | 'Product' | 'Program'

export type SessionUser = {
  message: string
  full_name?: string
}

export type FrappeListResponse<T> = {
  data: T[]
}

export type FrappeDocResponse<T> = {
  data: T
}

type FrappeMethodResponse<T> = {
  message: T
}

export type BankProductRate = {
  name: string
  rate_type: string
  value: number
  unit: string
  currency?: string
  effective_from: string
  effective_to?: string
}

export type BankProduct = {
  name: string
  product_code: string
  product_name?: string
  object_type: string
  status?: string
  object_version?: number
  effective_from?: string
  effective_to?: string
  integration_key?: string
  description?: string
  modified?: string
  rates?: BankProductRate[]
}

export type BankOffer = {
  name: string
  offer_code: string
  offer_name?: string
  object_type: string
  product?: string
  status?: string
  audience_segment?: string
  headline?: string
  start_date?: string
  end_date?: string
  object_version?: number
  modified?: string
}

export type BankProgram = {
  name: string
  program_code: string
  program_name?: string
  object_type: string
  program_type: string
  program_owner: string
  status?: string
  object_version?: number
  description?: string
  modified?: string
}

export type BankObjectTypeField = {
  label: string
  field_key: string
  data_type?: string
  required?: boolean
  required_rule?: unknown
  visibility_rule?: unknown
  instructions?: string
  source_type?: string
  options?: string | string[] | null
  display_order?: number
  unique_identifier?: boolean
}

export type BankObjectTypeGroup = {
  name: string
  database_name?: string
  instructions?: string
  color?: string
  repeatable?: boolean
  display_order?: number
  fields: BankObjectTypeField[]
}

export type BankObjectType = {
  name: string
  type_code: string
  object_kind: ObjectKind
  type_name?: string
  enabled?: boolean | number
  schema_version?: number
  version_policy?: string
  default_code_prefix?: string
  default_status?: string
  program_type?: string
  program_owner?: string
  modified?: string
}

export type DefinitionState = 'Draft' | 'Published' | 'Retired'

export type ObjectTypeAudit = {
  created_at?: string
  created_by?: string
  updated_at?: string
  updated_by?: string
}

export type ObjectTypeCapabilities = {
  can_edit?: boolean
  can_publish?: boolean
  can_retire?: boolean
  can_restore?: boolean
}

export type ObjectTypeFieldDefinition = BankObjectTypeField & {
  field_id?: string
  friendly_name?: string
  enabled?: boolean | number
  source_config?: Record<string, unknown> | null
  audit?: ObjectTypeAudit
}

export type ObjectTypeGroupDefinition = {
  group_id?: string
  name?: string
  friendly_name?: string
  database_name: string
  display_order?: number
  instructions?: string
  color?: string
  enabled?: boolean | number
  repeatable?: boolean | number
  field_count?: number
  fields: ObjectTypeFieldDefinition[]
  audit?: ObjectTypeAudit
}

export type ObjectTypeStatusDefinition = {
  status_id?: string
  name?: string
  status_name: string
  status_group?: string
  color?: string
  display_order?: number
  is_default?: boolean | number
  default?: boolean | number
  enabled?: boolean | number
  offers_editable?: boolean | number
  editable?: boolean | number
  validate_required_fields?: boolean | number
  allowed_roles?: string[] | string
  edit_roles?: string[]
  transition_roles?: string[]
  actions?: Array<{ action_id?: string; action_code?: string; label?: string; target_status?: string }>
  audit?: ObjectTypeAudit
}

export type ObjectTypeMappingDefinition = {
  mapping_id?: string
  name?: string
  mapping_name?: string
  export_profile?: string
  target_system?: string
  source_group_key?: string
  source_field_key?: string
  target_path?: string
  transform_rule?: unknown
  enabled?: boolean | number
  entries?: Array<Record<string, unknown>>
  audit?: ObjectTypeAudit
}

export type ObjectTypeConnectionDefinition = {
  connection_id?: string
  name?: string
  code?: string
  display_name?: string
  connection_name?: string
  business_object_name?: string
  target_object_kind?: string
  target_doctype?: string
  cardinality?: 'One' | 'Many'
  display_order?: number
  enabled?: boolean | number
  audit?: ObjectTypeAudit
}

export type ObjectTypeWidgetDefinition = {
  widget_id?: string
  registry_key: string
  display_name?: string
  type?: string
  display_order?: number
  enabled?: boolean | number
  settings?: Record<string, unknown>
  visibility_roles?: string[]
  audit?: ObjectTypeAudit
}

export type ObjectTypeDefinition = BankObjectType & {
  definition_state: DefinitionState
  groups: ObjectTypeGroupDefinition[]
  statuses: ObjectTypeStatusDefinition[]
  mapping_profiles?: ObjectTypeMappingDefinition[]
  mappings?: ObjectTypeMappingDefinition[]
  connections: ObjectTypeConnectionDefinition[]
  widgets: ObjectTypeWidgetDefinition[]
  group_count?: number
  field_count?: number
  status_count?: number
  audit?: ObjectTypeAudit
  capabilities?: ObjectTypeCapabilities
}

export type ObjectTypeDefinitionSummary = Omit<ObjectTypeDefinition, 'groups' | 'statuses' | 'connections' | 'widgets'> & {
  groups?: ObjectTypeGroupDefinition[]
  statuses?: ObjectTypeStatusDefinition[]
  connections?: ObjectTypeConnectionDefinition[]
  widgets?: ObjectTypeWidgetDefinition[]
}

export type ObjectTypeListResult = {
  items: ObjectTypeDefinitionSummary[]
  next_cursor?: string
  total?: number
}

export type ObjectTypeValidationResult = {
  valid: boolean
  errors?: Array<{ path?: string; code?: string; message: string }>
  warnings?: Array<{ path?: string; code?: string; message: string } | string>
}

export type AvailableWidget = {
  registry_key: string
  display_name: string
  description?: string
  type?: string
  settings_schema?: Record<string, unknown>
}

export type ObjectTypeAdminMutation =
  | 'update_object_type'
  | 'clone_object_type'
  | 'publish_object_type'
  | 'retire_object_type'
  | 'restore_object_type'
  | 'create_group'
  | 'update_group'
  | 'reorder_groups'
  | 'set_group_enabled'
  | 'delete_group'
  | 'create_field'
  | 'update_field'
  | 'reorder_fields'
  | 'set_field_enabled'
  | 'delete_field'
  | 'create_status'
  | 'update_status'
  | 'reorder_statuses'
  | 'set_status_enabled'
  | 'delete_status'
  | 'create_status_action'
  | 'update_status_action'
  | 'delete_status_action'
  | 'create_mapping_profile'
  | 'update_mapping_profile'
  | 'delete_mapping_profile'
  | 'upsert_mapping_entries'
  | 'create_connection'
  | 'update_connection'
  | 'reorder_connections'
  | 'set_connection_enabled'
  | 'delete_connection'
  | 'update_object_type_widgets'

export type ObjectTypeStatus = {
  name: string
  default?: boolean
  editable?: boolean
  validate_required_fields?: boolean
  allowed_roles?: string[]
  transition_action?: string
}

export type ObjectTypeMapping = {
  name: string
  target_system?: string
  source_group_key?: string
  source_field_key?: string
  target_path?: string
  transform_rule?: unknown
}

export type ObjectMetadataValue = {
  group_key: string
  row_key: number
  field_key: string
  data_type: string
  value: unknown
}

export type ObjectMetadata = {
  object_type: string
  type_name?: string
  object_kind: ObjectKind
  object_id?: string
  schema_version?: number
  default_status?: string
  program_type?: string
  program_owner?: string
  standard_fields?: string[]
  groups: BankObjectTypeGroup[]
  statuses: ObjectTypeStatus[]
  mappings: ObjectTypeMapping[]
  values?: ObjectMetadataValue[]
}

export type CreateObjectInput = {
  object_type: string
  code: string
}

export type CreateObjectResult = {
  doctype: 'Bank Offer' | 'Bank Product' | 'Bank Program'
  name: string
  object_type: string
  code: string
  status: string
  version: number
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const method = (options.method ?? 'GET').toUpperCase()
  const needsCsrfToken = !['GET', 'HEAD', 'OPTIONS'].includes(method) && path !== '/method/login'
  const requestHeaders: Record<string, string> = {
    Accept: 'application/json',
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> | undefined),
  }

  if (needsCsrfToken) requestHeaders['X-Frappe-CSRF-Token'] = await getCsrfToken()

  const response = await fetch(`${apiBase}${path}`, {
    ...options,
    credentials: 'include',
    headers: requestHeaders,
  })

  if (!response.ok) {
    const body = await response.text()
    throw new Error(readFrappeError(body) || `Frappe request failed with HTTP ${response.status}`)
  }

  return response.json() as Promise<T>
}

async function getCsrfToken() {
  if (csrfToken) return csrfToken

  const response = await fetch(`${frappePageBase}/app`, {
    cache: 'no-store',
    credentials: 'include',
    headers: { Accept: 'text/html' },
  })
  if (!response.ok) throw new Error('Unable to authorize this action with the current Frappe session.')

  const html = await response.text()
  const tokenMatch = html.match(/frappe\.csrf_token\s*=\s*["']([^"']+)["']/)
  if (!tokenMatch?.[1]) throw new Error('The current Frappe session did not provide an authorization token.')

  csrfToken = tokenMatch[1]
  return csrfToken
}

function readFrappeError(body: string) {
  if (/^\s*<!doctype html|^\s*<html/i.test(body)) return ''
  try {
    const parsed = JSON.parse(body) as {
      exc_type?: string
      exception?: string
      _server_messages?: string
      message?: string | { message?: string; code?: string }
    }

    if (typeof parsed.message === 'string' && parsed.message) return stripHtml(parsed.message)
    if (parsed.message && typeof parsed.message === 'object' && parsed.message.message) {
      return stripHtml(parsed.message.message)
    }

    if (parsed._server_messages) {
      const messages = JSON.parse(parsed._server_messages) as string[]
      const firstMessage = messages[0] ? JSON.parse(messages[0]) : undefined
      if (firstMessage?.message) return stripHtml(firstMessage.message)
    }

    if (parsed.exception) return stripHtml(parsed.exception)
    if (parsed.exc_type) return parsed.exc_type
  } catch {
    return body.trim().slice(0, 240)
  }
  return body.trim().slice(0, 240)
}

function stripHtml(value: string) {
  return value.replace(/<[^>]*>/g, '')
}

function resourceQuery(fieldNames: string[], filters?: Record<string, string | number>) {
  const params = new URLSearchParams({
    fields: JSON.stringify(fieldNames),
    limit_page_length: '100',
    order_by: 'modified desc',
  })
  if (filters) params.set('filters', JSON.stringify(filters))
  return params.toString()
}

function methodPath(method: string) {
  return `/method/${methodNamespace}.${method}`
}

function objectTypeMethodPath(method: string) {
  return `/method/${objectTypeMethodNamespace}.${method}`
}

async function callMethod<T>(method: string, options: RequestInit = {}) {
  const response = await request<FrappeMethodResponse<T>>(methodPath(method), options)
  return response.message
}

function unwrapObjectTypeResult<T>(value: T | { data: T; warnings?: unknown[] }) {
  if (value && typeof value === 'object' && 'data' in value) return (value as { data: T }).data
  return value as T
}

async function callObjectTypeMethod<T>(method: string, options: RequestInit = {}) {
  const response = await request<FrappeMethodResponse<T | { data: T; warnings?: unknown[] }>>(
    objectTypeMethodPath(method),
    options,
  )
  return unwrapObjectTypeResult(response.message)
}

export async function login(username: string, password: string) {
  csrfToken = ''
  return request<SessionUser>('/method/login', {
    method: 'POST',
    body: JSON.stringify({ usr: username, pwd: password }),
  })
}

export async function getLoggedInUser() {
  const session = await request<FrappeMethodResponse<string>>('/method/frappe.auth.get_logged_user')
  return session.message
}

export async function logout() {
  const response = await request<{ message: string }>('/method/logout', { method: 'POST' })
  csrfToken = ''
  return response
}

export async function listObjectTypes(objectKind: ObjectKind) {
  const query = resourceQuery(
    [
      'name',
      'type_code',
      'type_name',
      'object_kind',
      'enabled',
      'schema_version',
      'version_policy',
      'default_code_prefix',
      'default_status',
      'program_type',
      'program_owner',
      'modified',
    ],
    { object_kind: objectKind, enabled: 1 },
  )
  const list = await request<FrappeListResponse<BankObjectType>>(`/resource/Bank Object Type?${query}`)
  return list.data
}

export async function getObjectType(name: string) {
  const detail = await request<FrappeDocResponse<BankObjectType>>(
    `/resource/Bank Object Type/${encodeURIComponent(name)}`,
  )
  return detail.data
}

export async function listProducts() {
  const query = resourceQuery([
    'name',
    'product_code',
    'product_name',
    'object_type',
    'status',
    'object_version',
    'effective_from',
    'effective_to',
    'integration_key',
    'description',
    'modified',
  ])
  const list = await request<FrappeListResponse<BankProduct>>(`/resource/Bank Product?${query}`)

  return Promise.all(
    list.data.map(async (product) => {
      const detail = await request<FrappeDocResponse<BankProduct>>(
        `/resource/Bank Product/${encodeURIComponent(product.name)}`,
      )
      return { ...product, rates: detail.data.rates ?? [] }
    }),
  )
}

export async function listOffers() {
  const query = resourceQuery([
    'name',
    'offer_code',
    'offer_name',
    'object_type',
    'product',
    'status',
    'object_version',
    'audience_segment',
    'headline',
    'start_date',
    'end_date',
    'modified',
  ])
  const list = await request<FrappeListResponse<BankOffer>>(`/resource/Bank Offer?${query}`)
  return list.data
}

export async function listPrograms() {
  const query = resourceQuery([
    'name',
    'program_code',
    'program_name',
    'object_type',
    'status',
    'object_version',
    'program_type',
    'program_owner',
    'description',
    'modified',
  ])
  const list = await request<FrappeListResponse<BankProgram>>(`/resource/Bank Program?${query}`)
  return list.data
}

export function createOffer(input: CreateObjectInput) {
  return callMethod<CreateObjectResult>('create_offer', { method: 'POST', body: JSON.stringify(input) })
}

export function createProduct(input: CreateObjectInput) {
  return callMethod<CreateObjectResult>('create_product', { method: 'POST', body: JSON.stringify(input) })
}

export function createProgram(input: CreateObjectInput) {
  return callMethod<CreateObjectResult>('create_program', { method: 'POST', body: JSON.stringify(input) })
}

export function getTypeMetadata(objectType: string) {
  const params = new URLSearchParams({ object_type: objectType })
  return callMethod<ObjectMetadata>(`get_type_metadata?${params.toString()}`)
}

export function getObjectMetadata(objectKind: ObjectKind, objectId: string) {
  const params = new URLSearchParams({ object_kind: objectKind, object_id: objectId })
  return callMethod<ObjectMetadata>(`get_object_metadata?${params.toString()}`)
}

export function saveObjectMetadata(
  objectKind: ObjectKind,
  objectId: string,
  values: ObjectMetadataValue[],
) {
  return callMethod<ObjectMetadata>('save_object_metadata', {
    method: 'POST',
    body: JSON.stringify({ object_kind: objectKind, object_id: objectId, values }),
  })
}

export async function listOfferTypeDefinitions(params: {
  search?: string
  state?: DefinitionState | 'All'
  enabled?: boolean
  cursor?: string
  page_size?: number
} = {}) {
  const query = new URLSearchParams({
    object_kind: 'Offer',
    page_size: String(params.page_size ?? 100),
  })
  if (params.search) query.set('search', params.search)
  if (params.state && params.state !== 'All') query.set('definition_state', params.state)
  if (typeof params.enabled === 'boolean') query.set('enabled', params.enabled ? '1' : '0')
  if (params.cursor) query.set('cursor', params.cursor)

  const result = await callObjectTypeMethod<
    ObjectTypeListResult | ObjectTypeDefinitionSummary[] | { items: ObjectTypeDefinitionSummary[]; total?: number }
  >(`list_object_types?${query.toString()}`)
  if (Array.isArray(result)) return { items: result, total: result.length }
  return {
    items: result.items ?? [],
    total: result.total,
    next_cursor: 'next_cursor' in result ? result.next_cursor : undefined,
  }
}

export function getOfferTypeDefinition(name: string) {
  const query = new URLSearchParams({ object_kind: 'Offer', name })
  return callObjectTypeMethod<ObjectTypeDefinition>(`get_object_type?${query.toString()}`)
}

export function createOfferTypeDefinition(input: {
  type_code: string
  type_name: string
  default_code_prefix?: string
  version_policy?: string
  idempotency_key: string
}) {
  return callObjectTypeMethod<ObjectTypeDefinition>('create_object_type', {
    method: 'POST',
    body: JSON.stringify({ object_kind: 'Offer', ...input }),
  })
}

export function validateOfferTypeDefinition(name: string, expectedModified?: string) {
  return callObjectTypeMethod<ObjectTypeValidationResult>('validate_object_type', {
    method: 'POST',
    body: JSON.stringify({ object_kind: 'Offer', name, expected_modified: expectedModified }),
  })
}

export function runOfferTypeMutation<T = unknown>(
  method: ObjectTypeAdminMutation,
  name: string,
  payload: Record<string, unknown> = {},
  expectedModified?: string,
) {
  return callObjectTypeMethod<T>(method, {
    method: 'POST',
    body: JSON.stringify({
      object_kind: 'Offer',
      name,
      expected_modified: expectedModified,
      ...payload,
    }),
  })
}

export async function listAvailableOfferTypeWidgets() {
  const query = new URLSearchParams({ object_kind: 'Offer' })
  const result = await callObjectTypeMethod<AvailableWidget[] | { items: AvailableWidget[] }>(
    `list_available_widgets?${query.toString()}`,
  )
  return Array.isArray(result) ? result : result.items ?? []
}
