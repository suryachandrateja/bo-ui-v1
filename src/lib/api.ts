/** The control plane's command surface, typed. */

import { command, list, query } from './client'

const NS = 'banking_dashboard'

export type Kind = {
  name: string
  kind_name: string
  enabled: boolean
  description?: string | null
  is_provisioned: boolean
  definition_state: 'Draft' | 'Published'
  modified: string
}

export type ObjectTypeRow = {
  name: string
  type_name: string
  object_kind: string
  definition_state: 'Draft' | 'Published' | 'Retired'
  generated_doctype?: string | null
  published_revision?: string | null
  modified: string
}

export type ObjectTypeFieldDefinition = {
  field_id: string
  friendly_name: string
  label: string
  field_key: string
  data_type: string
  options?: string | null
  required: boolean
}

export type ObjectTypeGroupDefinition = {
  group_id: string
  friendly_name: string
  database_name: string
  instructions?: string | null
  repeatable: boolean
  fields: ObjectTypeFieldDefinition[]
}

export type ObjectTypeAggregate = ObjectTypeRow & {
  type_code: string
  default_code_prefix?: string | null
  group_count: number
  field_count: number
  groups: ObjectTypeGroupDefinition[]
}

export type NodeRow = {
  name: string
  object_kind: string
  object_type: string
  type_revision: string
  content_doctype: string
  display_name?: string
  lifecycle_state?: string
  current_content_revision?: string | null
  effective_from?: string | null
  effective_to?: string | null
  modified: string
}

export type LandscapeItem = {
  name: string
  display_name?: string | null
  object_kind: string
  kind_name?: string | null
  object_type: string
  type_name?: string | null
  type_revision?: string | null
  lifecycle_state?: string | null
  current_content_revision?: string | null
  effective_from?: string | null
  effective_to?: string | null
  governance_state?: ContentRevisionRow['governance_state'] | null
  business_version?: number | null
  needs_attention?: boolean | 0 | 1
  modified: string
}

export type LandscapeArea = {
  object_kind: string
  name: string
  description?: string | null
  object_count: number
  template_count: number
  attention_count: number
  draft_count: number
  release_count: number
}

export type LandscapePath = {
  source_kind: string
  target_kind: string
  connection_count: number
  relationships?: string[]
}

export type LandscapeSnapshot = {
  audience?: string | null
  summary: {
    area_count: number
    object_count: number
    template_count: number
    attention_count: number
    draft_count: number
    release_count: number
  }
  areas: LandscapeArea[]
  paths: LandscapePath[]
  attention: LandscapeItem[]
  items: LandscapeItem[]
  next_cursor?: string | null
  page_size: number
  overlays: { object_kind: string; semantic_role: string }[]
  excluded_kinds: string[]
}

export type ContractField = {
  field_key: string
  field_id: string
  label: string
  data_type: string
  options?: string | null
  required: boolean
  enabled: boolean
  unique_identifier: boolean
  instructions?: string | null
  display_order: number
  group_key?: string | null
  group_label?: string | null
  group_instructions?: string | null
  group_display_order: number
  repeatable: boolean
  source_layer: 'kind' | 'type' | 'object'
  overridden_by: string[]
}

export type ContentRevisionRow = {
  name: string
  revision_number: number
  business_version: number
  content_state: 'Draft' | 'Published'
  governance_state: 'Draft' | 'Approved' | 'Scheduled' | 'Active' | 'Superseded' | 'Withdrawn'
  type_revision: string
  base_revision?: string | null
  activation_base_revision?: string | null
  change_set?: string | null
  content_checksum?: string
  dependency_checksum?: string
  published_at?: string | null
  published_by?: string | null
  scheduled_for?: string | null
  activated_at?: string | null
  activated_by?: string | null
}

export type ContentRevisionListRow = ContentRevisionRow & {
  node: string
  object_type: string
  modified: string
}

export type ContentView = {
  node: string
  object_type: string
  object_type_label: string
  type_revision: string
  published: RevisionContent | null
  pending: RevisionContent | null
  draft: RevisionContent | null
  contract: ContractField[]
  history: ContentRevisionRow[]
}

export type RevisionContent = {
  revision: string
  revision_number: number
  business_version: number
  governance_state: ContentRevisionRow['governance_state']
  base_revision?: string | null
  activation_base_revision?: string | null
  scheduled_for?: string | null
  content: Record<string, unknown>
  checksum: string
}

export type ImpactFinding = {
  category: string
  severity: 'info' | 'warn' | 'block'
  count: number
  summary: string
  sample: string[]
}

export type ImpactReport = {
  operation: string
  subject: string
  decision: 'allow' | 'warn' | 'block'
  affected: number
  findings: ImpactFinding[]
}

export type Capabilities = {
  user: string
  deployment: Record<string, boolean>
  by_kind: Record<string, Record<string, boolean>>
  by_type?: Record<string, Record<string, boolean>>
  readable_kinds: string[]
}

export type AudienceLensRow = {
  name: string
  audience?: string | null
  label?: string | null
  lens_name?: string | null
  description?: string | null
  object_nodes?: string[] | string | null
  object_kinds?: string[] | string | null
  object_types?: string[] | string | null
  enabled?: boolean | 0 | 1
  display_order?: number
}

export type EdgeView = {
  link: string
  link_definition: string
  doctype: string
  label: string
  other: string
  other_kind?: string
  other_type?: string
  other_name?: string
  qualifier?: string | null
  effective_from?: string | null
  effective_to?: string | null
  version_behavior?: 'Reference' | 'Versioned Dependency'
  dependent_endpoint?: 'Source' | 'Target' | null
  dependent_revision?: string | null
  provider_revision?: string | null
}

export type ConnectionRow = {
  link: string
  link_definition: string
  connection_name: string
  relationship: string
  source: string
  source_name: string
  source_kind: string
  source_type: string
  target: string
  target_name: string
  target_kind: string
  target_type: string
  qualifier?: string | null
  qualifier_name?: string | null
  effective_from?: string | null
  effective_to?: string | null
  version_behavior?: 'Reference' | 'Versioned Dependency'
  dependent_endpoint?: 'Source' | 'Target' | null
  dependent_revision?: string | null
  provider_revision?: string | null
}

export const BUSINESS_CAPABILITY_LINK = 'LedgerObjectHasBusinessCapability'

export function isCapabilityRelationship(edge: { link_definition: string }) {
  return edge.link_definition === BUSINESS_CAPABILITY_LINK
}

export type AccessCapability = 'read' | 'author' | 'publish' | 'govern'
export type AccessScope = 'Deployment' | 'Object Kind' | 'Object Type'

export type AccessUserRow = {
  user: string
  display_name: string
  enabled: boolean
  user_type: string
  capabilities: AccessCapability[]
  sources: string[]
  scopes: string[]
}

export type IdentityType = 'Person' | 'Managed Agent' | 'Service Account'

export type IdentityAccessGrant = {
  grant_id: string
  capability: AccessCapability
  scope: AccessScope
  object_kind?: string | null
  object_kind_label?: string | null
  object_type?: string | null
  object_type_label?: string | null
}

export type IdentityRow = {
  identity_id: string
  identity_type: IdentityType
  display_name: string
  identifier: string
  enabled: boolean
  source: 'Frappe' | 'Ledger'
  system_user?: string | null
  email?: string | null
  department?: string | null
  purpose?: string | null
  accountable_user?: string | null
  owning_team?: string | null
  owner_or_team?: string | null
  last_activity?: string | null
  created_at: string
  modified_at: string
  capabilities: AccessCapability[]
  access_sources: string[]
  scopes: string[]
  access_grants?: IdentityAccessGrant[]
}

export type CreateIdentityInput = {
  identity_type: IdentityType
  display_name: string
  email?: string
  department?: string
  purpose?: string
  accountable_user?: string
  owning_team?: string
}

export type LinkSearchOption = {
  value: string
  description?: string | null
}

export type LinkDefinitionRow = {
  name: string
  link_name: string
  forward_label: string
  inverse_label: string
  definition_state: 'Draft' | 'Published'
  generated_doctype?: string | null
  enabled: 0 | 1
  version_behavior: 'Reference' | 'Versioned Dependency'
  dependent_endpoint?: 'Source' | 'Target' | null
  adoption_policy: 'Manual'
  cascade_allowed: 0 | 1
}

export type LinkDefinitionDraft = {
  link_definition: string
  draft_revision: string
  preset: string
  bounds: Record<string, number | null>
}

export type PublishedLinkDefinition = {
  link_definition: string
  published_revision: string
  generated_doctype: string
}

export type DependencyRow = {
  name: string
  owner_revision: string
  owner_is_draft: boolean
  dependent_node: string
  link_definition: string
  definition_revision: string
  link_record: string
  dependent_endpoint: 'Source' | 'Target'
  provider_node: string
  provider_name: string
  provider_kind?: string | null
  provider_revision: string
  pinned_revision_number: number
  pinned_business_version: number
  pinned_state: ContentRevisionRow['governance_state']
  available_revision?: string | null
  available_revision_number?: number | null
  available_business_version?: number | null
  update_available: boolean
  cascade_allowed: boolean
  effective_from?: string | null
  effective_to?: string | null
}

export type DependencyView = {
  node: string
  owner_revision?: string | null
  is_draft: boolean
  items: DependencyRow[]
}

export type ChangeSetItem = {
  name: string
  item_type: 'Root' | 'Dependent'
  node: string
  node_name: string
  included: boolean
  draft_revision?: string | null
  base_revision?: string | null
  dependency_snapshot?: string | null
  provider_node?: string | null
  from_revision?: string | null
  to_revision: string
  item_state: 'Proposed' | 'Prepared' | 'Approved' | 'Activated' | 'Skipped' | 'Conflict'
  conflict_message?: string | null
}

export type ChangeSet = {
  name: string
  title: string
  reason?: string | null
  state: 'Draft' | 'Prepared' | 'Approved' | 'Scheduled' | 'Active' | 'Failed' | 'Withdrawn'
  root_node: string
  root_name: string
  target_revision: string
  scheduled_for?: string | null
  approved_at?: string | null
  approved_by?: string | null
  activated_at?: string | null
  activated_by?: string | null
  modified: string
  items: ChangeSetItem[]
}

/* ---------- reads ---------- */

export const listKinds = () => query<Kind[]>(`${NS}.object_kind_api.list_object_kinds`)

export const listObjectTypes = () =>
  list<ObjectTypeRow>('BankObjectType', {
    fields: [
      'name',
      'type_name',
      'object_kind',
      'definition_state',
      'generated_doctype',
      'published_revision',
      'modified',
    ],
  })

export const listNodes = () =>
  list<NodeRow>('BankObjectNode', {
    fields: [
      'name',
      'object_kind',
      'object_type',
      'type_revision',
      'content_doctype',
      'display_name',
      'lifecycle_state',
      'current_content_revision',
      'effective_from',
      'effective_to',
      'modified',
    ],
    orderBy: 'modified desc',
  })

export const getNode = async (node: string) => {
  const rows = await list<NodeRow>('BankObjectNode', {
    fields: [
      'name',
      'object_kind',
      'object_type',
      'type_revision',
      'content_doctype',
      'display_name',
      'lifecycle_state',
      'current_content_revision',
      'effective_from',
      'effective_to',
      'modified',
    ],
    filters: { name: node },
    limit: 1,
  })
  return rows[0] ?? null
}

export const listLinkDefinitions = () =>
  list<LinkDefinitionRow>('BankLinkDefinition', {
    fields: [
      'name',
      'link_name',
      'forward_label',
      'inverse_label',
      'definition_state',
      'generated_doctype',
      'enabled',
      'version_behavior',
      'dependent_endpoint',
      'adoption_policy',
      'cascade_allowed',
    ],
    orderBy: 'name asc',
  })

export const listContentRevisions = () =>
  list<ContentRevisionListRow>('BankObjectContentRevision', {
    fields: [
      'name',
      'node',
      'object_type',
      'revision_number',
      'business_version',
      'content_state',
      'governance_state',
      'type_revision',
      'base_revision',
      'activation_base_revision',
      'change_set',
      'content_checksum',
      'dependency_checksum',
      'published_at',
      'published_by',
      'scheduled_for',
      'activated_at',
      'activated_by',
      'modified',
    ],
    orderBy: 'node asc, revision_number desc',
  })

export const getContent = (node: string) => query<ContentView>(`${NS}.api.content.get_content`, { node })

export async function traverse(node: string, cursor?: string) {
  const page = await query<{
    node: string
    outbound: EdgeView[]
    inbound: EdgeView[]
    next_cursor?: string | null
    page_size?: number
  }>(`${NS}.api.link.traverse`, { node, cursor, page_size: 50 })
  return {
    node,
    outbound: page.outbound ?? [],
    inbound: page.inbound ?? [],
    next_cursor: page.next_cursor ?? null,
    page_size: page.page_size ?? 50,
  }
}

export async function listConnections(cursor?: string) {
  const result = await query<
    | ConnectionRow[]
    | { items: ConnectionRow[]; next_cursor?: string | null; page_size?: number }
  >(`${NS}.api.link.list_connections`, { cursor, page_size: 50 })
  if (Array.isArray(result)) {
    return { items: result, next_cursor: null, page_size: result.length }
  }
  return {
    items: result.items ?? [],
    next_cursor: result.next_cursor ?? null,
    page_size: result.page_size ?? 50,
  }
}

export const getDependencies = (node: string) =>
  query<DependencyView>(`${NS}.api.versioning.get_dependencies`, { node })

export const listChangeSets = () => query<ChangeSet[]>(`${NS}.api.versioning.list_change_sets`)

export const getChangeSet = (name: string) =>
  query<ChangeSet>(`${NS}.api.versioning.get_change_set`, { name })

export const listAccessUsers = () => query<AccessUserRow[]>(`${NS}.api.governance.list_access_users`)

export const listIdentities = () => query<IdentityRow[]>(`${NS}.api.identity.list_identities`)

export const getIdentity = (identityId: string) =>
  query<IdentityRow>(`${NS}.api.identity.get_identity`, { identity_id: identityId })

export const createIdentity = (input: CreateIdentityInput) =>
  command<IdentityRow>(`${NS}.api.identity.create_identity`, input)

export const setIdentityEnabled = (identityId: string, enabled: boolean) =>
  command<IdentityRow>(`${NS}.api.identity.set_identity_enabled`, {
    identity_id: identityId,
    enabled,
  })

export const grantIdentityAccess = (input: {
  identity_id: string
  capability: AccessCapability
  scope: AccessScope
  object_kind?: string
  object_type?: string
}) => command<IdentityRow>(`${NS}.api.identity.grant_identity_access`, input)

export const revokeIdentityAccess = (identityId: string, grantId: string) =>
  command<IdentityRow>(`${NS}.api.identity.revoke_identity_access`, {
    identity_id: identityId,
    grant_id: grantId,
  })

export const searchLinkedRecords = (doctype: string, text = '') =>
  query<LinkSearchOption[]>('frappe.desk.search.search_link', {
    doctype,
    txt: text,
    page_length: 40,
  })

export const previewImpact = (operation: string, subject: string) =>
  query<ImpactReport>(`${NS}.api.governance.preview_impact`, { operation, subject })

export const myCapabilities = () => query<Capabilities>(`${NS}.api.governance.my_capabilities`)

/**
 * Audience lenses are an optional presentation layer. Deployments that have
 * not enabled the endpoint fall back to the unfiltered "Entire bank" lens in
 * the client; authorization continues to come from capabilities.
 */
export async function listAudienceLenses() {
  const rows: AudienceLensRow[] = []
  let cursor: string | undefined

  do {
    const result = await query<
      | AudienceLensRow[]
      | { items: AudienceLensRow[]; next_cursor?: string | null }
    >(`${NS}.api.landscape.list_audience_lenses`, { cursor, page_size: 100 })
    if (Array.isArray(result)) return result
    rows.push(
      ...(result.items ?? []).map((row) => ({
        ...row,
        name: row.audience || row.name,
        label: row.label || row.name,
      })),
    )
    cursor = result.next_cursor || undefined
  } while (cursor)

  return rows
}

export function getLandscapeSnapshot(input: {
  audience?: string
  objectKinds?: string[]
  objectTypes?: string[]
  search?: string
  lifecycleStates?: string[]
  effectiveOn?: string
  cursor?: string
  pageSize?: number
} = {}) {
  return query<LandscapeSnapshot>(`${NS}.api.landscape.get_landscape_snapshot`, {
    audience: input.audience,
    object_kinds: input.objectKinds?.length ? JSON.stringify(input.objectKinds) : undefined,
    object_types: input.objectTypes?.length ? JSON.stringify(input.objectTypes) : undefined,
    search: input.search?.trim() || undefined,
    lifecycle_states: input.lifecycleStates?.length
      ? JSON.stringify(input.lifecycleStates)
      : undefined,
    effective_on: input.effectiveOn,
    cursor: input.cursor,
    page_size: input.pageSize ?? 50,
  })
}

export async function listObjectTypesForKind(objectKind: string) {
  const rows: ObjectTypeRow[] = []
  let cursor: string | undefined

  do {
    const result = await query<{ items: ObjectTypeRow[]; next_cursor?: string | null }>(
      `${NS}.object_type_api.list_object_types`,
      { object_kind: objectKind, enabled: 1, cursor, page_size: 100 },
    )
    rows.push(...(result.items ?? []))
    cursor = result.next_cursor || undefined
  } while (cursor)

  return rows
}

/* ---------- commands ---------- */

export const createObjectKind = (input: {
  kind_code: string
  kind_name: string
  description?: string
  enabled?: boolean
}) => command<Kind>(`${NS}.object_kind_api.create_object_kind`, input)

export const createObjectType = (input: {
  object_kind: string
  type_code: string
  type_name: string
  default_code_prefix?: string
}) => command<ObjectTypeAggregate>(`${NS}.object_type_api.create_object_type`, input)

export const createObjectTypeGroup = (input: {
  object_kind: string
  name: string
  expected_modified: string
  friendly_name: string
  database_name: string
  instructions?: string
  repeatable?: boolean
}) => command<ObjectTypeAggregate>(`${NS}.object_type_api.create_group`, input)

export const createObjectTypeField = (input: {
  object_kind: string
  name: string
  expected_modified: string
  group_id: string
  friendly_name: string
  field_key: string
  data_type: string
  options?: string
  instructions?: string
  required?: boolean
}) => command<ObjectTypeAggregate>(`${NS}.object_type_api.create_field`, {
  ...input,
  source_type: 'Manual',
})

export const publishObjectType = (object_kind: string, name: string, expected_modified: string) =>
  command<ObjectTypeAggregate>(`${NS}.object_type_api.publish_object_type`, {
    object_kind,
    name,
    expected_modified,
  })

export const defineLink = (input: {
  link_code: string
  link_name: string
  forward_label: string
  inverse_label: string
  source_kinds: string[]
  target_kinds: string[]
  preset: '1:1' | '1:N' | 'N:1' | 'N:N'
  version_behavior: 'Reference' | 'Versioned Dependency'
  dependent_endpoint?: 'Source' | 'Target'
  adoption_policy?: 'Manual'
  cascade_allowed?: boolean
}) => command<LinkDefinitionDraft>(`${NS}.api.link.define_link`, input)

export const publishLinkDefinition = (link_code: string) =>
  command<PublishedLinkDefinition>(`${NS}.api.link.publish_link_definition`, { link_code })

export const createNamedObject = (input: {
  object_type: string
  display_name: string
  type_revision?: string
  values?: Record<string, unknown>
}) => command<{ node: string; content_doctype: string; draft: string | null }>(
  `${NS}.api.named_object.create_named_object`,
  input,
)

export const saveContentDraft = (node: string, values: Record<string, unknown>) =>
  command<{ draft: string; revision_number: number; checksum: string }>(
    `${NS}.api.content.save_content_draft`,
    { node, values },
  )

export const publishContent = (node: string) =>
  command<{ published_revision: string; revision_number: number; checksum: string }>(
    `${NS}.api.content.publish_content`,
    { node },
  )

export const approveContent = (
  node: string,
  input: { business_version?: number; scheduled_for?: string } = {},
) =>
  command<{
    revision: string
    revision_number: number
    business_version: number
    governance_state: ContentRevisionRow['governance_state']
  }>(`${NS}.api.content.approve_content`, { node, ...input })

export const activateContent = (node: string, revision: string) =>
  command<{ revision: string; governance_state: ContentRevisionRow['governance_state'] }>(
    `${NS}.api.content.activate_content`,
    { node, revision },
  )

export const withdrawContent = (revision: string) =>
  command<{ revision: string; governance_state: ContentRevisionRow['governance_state'] }>(
    `${NS}.api.content.withdraw_content`,
    { revision },
  )

export const adoptDependency = (node: string, dependency: string, provider_revision: string) =>
  command<{ draft_revision: string; dependency: string; provider_revision: string }>(
    `${NS}.api.versioning.adopt_dependency`,
    { node, dependency, provider_revision },
  )

export const createChangeSet = (input: {
  root_node: string
  target_revision: string
  title?: string
  reason?: string
}) => command<ChangeSet>(`${NS}.api.versioning.create_change_set`, input)

export const setChangeSetItem = (name: string, item: string, included: boolean) =>
  command<ChangeSet>(`${NS}.api.versioning.set_change_set_item`, { name, item, included })

export const prepareChangeSet = (name: string) =>
  command<ChangeSet>(`${NS}.api.versioning.prepare_change_set`, { name })

export const approveChangeSet = (name: string, scheduled_for?: string) =>
  command<ChangeSet>(`${NS}.api.versioning.approve_change_set`, { name, scheduled_for })

export const activateChangeSet = (name: string) =>
  command<ChangeSet>(`${NS}.api.versioning.activate_change_set`, { name })
