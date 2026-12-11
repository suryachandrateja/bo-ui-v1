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
  source_type?: string | null
  source_config?: unknown
  options?: string | string[] | null
  instructions?: string | null
  required: boolean | 0 | 1
  required_rule?: unknown
  visibility_rule?: unknown
  unique_identifier?: boolean | 0 | 1
  display_order?: number
  enabled?: boolean | 0 | 1
}

export type ObjectTypeGroupDefinition = {
  group_id: string
  friendly_name: string
  database_name: string
  instructions?: string | null
  repeatable: boolean | 0 | 1
  display_order?: number
  enabled?: boolean | 0 | 1
  fields: ObjectTypeFieldDefinition[]
}

export type ObjectTypeRevisionSummary = {
  name: string
  revision_number: number
  definition_state: 'Draft' | 'Published' | 'Retired'
  base_schema_version?: number | null
  published_schema_version?: number | null
  is_active?: boolean | 0 | 1
  definition_checksum?: string | null
  modified: string
  modified_by?: string | null
  published_at?: string | null
  published_by?: string | null
  retired_at?: string | null
  retired_by?: string | null
}

export type ObjectTypeAggregate = ObjectTypeRow & {
  type_code: string
  default_code_prefix?: string | null
  enabled?: boolean | 0 | 1
  schema_version?: number
  version_policy?: string | null
  default_status?: string | null
  group_count: number
  field_count: number
  status_count?: number
  classification_rule_count?: number
  groups: ObjectTypeGroupDefinition[]
  audit?: {
    created_at?: string | null
    created_by?: string | null
    updated_at?: string | null
    updated_by?: string | null
  }
  can_manage?: boolean
  capabilities?: {
    can_edit: boolean
    can_publish: boolean
    can_retire?: boolean
    can_restore?: boolean
  }
  draft_revision?: string | null
  selected_definition?: 'draft' | 'published'
  selected_revision?: ObjectTypeRevisionSummary | null
  available_revisions?: {
    current: 'draft' | 'published' | null
    draft: ObjectTypeRevisionSummary | null
    published: ObjectTypeRevisionSummary | null
  }
  classification_rules?: ObjectTypeClassificationRule[]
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

export type InvestigationCapability = {
  capability_code: 'REWARD_EARNED_AS_OF'
  strategy: string
  strategy_code: string
  strategy_version: number
  label: string
  offer_node: string
  offer_name: string
  configuration: {
    currency: string
    timezone: string
    window_days: number
    threshold: string
    reward_amount: string
    default_as_of?: string
  }
  suggested_question: string
}

export type InvestigationAccount = {
  account_ref: string
  account_id: string
  client_code: string
  customer_name: string
  label: string
}

export type InvestigationEvidence = {
  transaction_id: string
  posted_at: string
  transaction_type: string
  status: string
  amount: string
  contribution: string
  decision: 'INCLUDED' | 'EXCLUDED'
  reason: string
  source: {
    delivery?: string
    row?: number
    mapping?: string
  }
}

export type InvestigationRun = {
  name: string
  capability_code: 'REWARD_EARNED_AS_OF'
  question: string
  context_node: string
  offer_name: string
  strategy: string
  strategy_version: number
  client_code: string
  account_id: string
  as_of: string
  status: 'RUNNING' | 'COMPLETED' | 'FAILED'
  answer_state: 'EARNED' | 'IN_PROGRESS' | 'NOT_EARNED' | 'UNABLE'
  answer: string
  result: {
    summary: {
      qualifying_total?: string | null
      threshold?: string
      reward_amount?: string
      currency?: string
      window_start?: string
      window_end?: string
      as_of?: string
    }
    conditions: Array<{
      label: string
      status: 'MET' | 'NOT_MET' | 'UNKNOWN'
    }>
  }
  evidence: InvestigationEvidence[]
  limitations: Array<{
    code: string
    message: string
  }>
  input_versions: Array<{
    delivery: string
    dataset: string
    mapping: string
    mode: 'SNAPSHOT' | 'CHANGES'
    checksum: string
    coverage_start?: string | null
    coverage_end?: string | null
  }>
  completed_at?: string | null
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
  matched_audiences?: AudienceReference[]
  matched_audience_count?: number
  classifications?: ClassificationReference[]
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
  classifications?: ClassificationReference[]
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
  classifications?: ClassificationReference[]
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

export type LensMatchMode = 'ALL' | 'ANY'

export type AudienceReference = {
  name: string
  label: string
}

export type AudienceConfigurationRow = {
  name: string
  audience?: string | null
  label: string
  description?: string | null
  category?: string | null
  lifecycle_state?: string | null
  current_content_revision?: string | null
  object_count?: number
  attachment_count?: number
  semantic_role?: 'audience'
  modified?: string | null
}

export type ObjectAudienceApplicability = {
  node: string
  items: AudienceReference[]
  next_cursor?: string | null
  page_size: number
  can_manage: boolean
  added?: string[]
  removed?: string[]
}

export type ManagedContextKey = 'audience' | 'business_capability'

export type ManagedContextContract = {
  key: ManagedContextKey
  label: string
  plural_label: string
  link_definition: string
  target_kind: string
  supported: boolean
  required: boolean
  minimum_count: number
  maximum_count: number | null
  source: 'INHERITED' | 'OBJECT_TYPE'
  adoption?: string | null
  modified?: string | null
}

export type ObjectTypeContexts = {
  object_type: string
  type_name: string
  object_kind: string
  can_manage: boolean
  contexts: ManagedContextContract[]
}

export type ObjectContextAssignment = ManagedContextContract & {
  items: AudienceReference[]
  can_manage: boolean
}

export type ObjectContexts = {
  node: string
  object_type: string
  can_manage: boolean
  contexts: ObjectContextAssignment[]
  changed_context?: ManagedContextKey
  added?: string[]
  removed?: string[]
}

export type CapabilityConfigurationRow = {
  name: string
  label: string
  description?: string | null
  category?: string | null
  lifecycle_state?: string | null
  current_content_revision?: string | null
  object_count?: number
  attachment_count?: number
  semantic_role?: 'business_capability'
  modified?: string | null
}

export type AudienceLensRow = {
  name: string
  label: string
  lens_name?: string | null
  description?: string | null
  audiences: AudienceReference[]
  match_mode: LensMatchMode
  enabled: boolean | 0 | 1
  display_order: number
  // Kept optional during rollout so an older deployment can still render its
  // single-audience presentation rows.
  audience?: string | null
  object_nodes?: string[] | string | null
  object_kinds?: string[] | string | null
  object_types?: string[] | string | null
}

export type ClassificationState = 'Draft' | 'Active' | 'Deprecated'

export type ClassificationSchemeRow = {
  name: string
  scheme_code?: string | null
  label: string
  description?: string | null
  state: ClassificationState
  enabled?: boolean | 0 | 1
  display_order?: number
  value_count?: number
  can_manage?: boolean
  modified?: string | null
}

export type ClassificationValueRow = {
  name: string
  value_code?: string | null
  scheme: string
  scheme_label?: string | null
  label: string
  description?: string | null
  state: ClassificationState
  enabled?: boolean | 0 | 1
  display_order?: number
  active_usage_count?: number
  draft_usage_count?: number
  can_manage?: boolean
  modified?: string | null
}

export type ClassificationReference = {
  name: string
  label: string
  scheme: string
  scheme_label?: string | null
}

export type ClassificationUsageRow = {
  node: string
  display_name?: string | null
  object_kind: string
  object_type: string
  revision: string
  revision_number?: number
  governance_state?: ContentRevisionRow['governance_state']
}

export type ClassificationValueUsage = {
  value: string
  scope: 'active' | 'draft' | 'history'
  summary: Record<string, number>
  items: ClassificationUsageRow[]
  next_cursor?: string | null
  page_size: number
}

export type ObjectTypeClassificationRule = {
  rule_id: string
  scheme: string
  scheme_label?: string | null
  minimum_count: number
  maximum_count: number | null
  display_order: number
  enabled: boolean | 0 | 1
  audit?: Record<string, unknown> | null
}

export type ObjectClassificationRule = ObjectTypeClassificationRule & {
  values: ClassificationValueRow[]
  selected: ClassificationReference[]
}

export type ObjectClassifications = {
  node: string
  object_type: string
  revision?: string | null
  revision_number?: number | null
  revision_state?: ContentRevisionRow['governance_state'] | null
  can_manage: boolean
  will_create_draft?: boolean
  rules: ObjectClassificationRule[]
  changed_scheme?: string
  added?: string[]
  removed?: string[]
}

export type MetadataPolicyCategory =
  | 'PLATFORM_INVARIANT'
  | 'BANK_POLICY'
  | 'ADVISORY_CHECK'

export type MetadataPolicyType =
  | 'REQUIRED_FIELD'
  | 'REQUIRED_CONNECTION'
  | 'EFFECTIVE_DATE_CONSISTENCY'
  | 'LIFECYCLE_CONSISTENCY'
  | 'BROKEN_REFERENCE'
  | 'ORPHAN_OBJECT'

export type MetadataPolicySeverity = 'ERROR' | 'WARNING'
export type MetadataPolicyScopeLevel = 'DEPLOYMENT' | 'OBJECT_KIND' | 'OBJECT_TYPE'

export type MetadataPolicyRow = {
  name: string
  label: string
  description?: string | null
  category: MetadataPolicyCategory
  policy_type: MetadataPolicyType
  severity: MetadataPolicySeverity
  enabled: boolean | 0 | 1
  system_managed: boolean | 0 | 1
  scope: {
    level: MetadataPolicyScopeLevel
    object_kind?: string | null
    object_type?: string | null
  }
  configuration: {
    field_key?: string | null
    link_definition?: string | null
    direction?: 'SOURCE' | 'TARGET' | 'EITHER'
    minimum_count?: number
    lifecycle_states?: string[]
    require_effective_from?: boolean
    require_effective_to?: boolean
  }
}

export type MetadataEvaluation = {
  node: string
  revision?: string | null
  summary: {
    error_count: number
    warning_count: number
    blocking: boolean
  }
  findings: Array<{
    policy: string
    label: string
    category: MetadataPolicyCategory
    source_type?: 'PLATFORM_VALIDATION' | 'GOVERNANCE_POLICY' | 'ADVISORY_CHECK'
    policy_type: MetadataPolicyType
    severity: MetadataPolicySeverity
    blocking: boolean
    path: string
    message: string
    correction: string
  }>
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

export const AUDIENCE_LINK = 'LedgerObjectTargetsAudience'
export const BUSINESS_CAPABILITY_LINK = 'LedgerObjectHasBusinessCapability'

/** Compatibility-only: hides graph rows left by deployments using the retired context overlay model. */
export function isContextRelationship(edge: { link_definition: string }) {
  return (
    edge.link_definition === AUDIENCE_LINK ||
    edge.link_definition === BUSINESS_CAPABILITY_LINK
  )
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

export type LinkDefinitionRevisionSummary = {
  name: string
  revision_number: number
  definition_state: 'Draft' | 'Published'
  is_active: boolean | 0 | 1
  is_frozen: boolean | 0 | 1
  definition_checksum?: string | null
  modified?: string | null
  modified_by?: string | null
  published_at?: string | null
  published_by?: string | null
}

export type LinkDefinitionEligibility = {
  kinds: string[]
  types: string[]
  unrestricted: boolean
}

export type LinkDefinitionBounds = {
  source_min: number
  source_max: number | null
  target_min: number
  target_max: number | null
}

export type LinkDefinitionField = {
  field_id?: string | null
  field_key: string
  friendly_name?: string | null
  label?: string | null
  data_type: string
  options?: string | string[] | null
  instructions?: string | null
  display_order?: number
  enabled?: boolean | 0 | 1
}

export type LinkDefinitionVersioning = {
  behavior: 'Reference' | 'Versioned Dependency'
  dependent_endpoint?: 'Source' | 'Target' | null
  adoption_policy: 'Manual'
  cascade_allowed: boolean | 0 | 1
}

export type LinkDefinitionAggregate = {
  link_definition: string
  link_code: string
  link_name: string
  forward_label: string
  inverse_label: string
  definition_state: 'Draft' | 'Published'
  enabled: boolean | 0 | 1
  selected_definition: 'published' | 'draft'
  selected_revision: LinkDefinitionRevisionSummary
  available_revisions: {
    current: 'published' | 'draft' | null
    published: LinkDefinitionRevisionSummary | null
    draft: LinkDefinitionRevisionSummary | null
  }
  draft_revision?: string | null
  published_revision?: string | null
  source: LinkDefinitionEligibility
  target: LinkDefinitionEligibility
  bounds: LinkDefinitionBounds
  preset?: '1:1' | '1:N' | 'N:1' | 'N:N' | string | null
  fields: LinkDefinitionField[]
  versioning: LinkDefinitionVersioning
  generated_doctype?: string | null
  audit: {
    created_at?: string | null
    created_by?: string | null
    updated_at?: string | null
    updated_by?: string | null
    last_published_at?: string | null
    last_published_by?: string | null
  }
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

export type MetadataGraphDirection = 'upstream' | 'downstream' | 'both'
export type MetadataGraphTraversalDirection = 'root' | 'upstream' | 'downstream'

export type MetadataGraphNode = {
  node: string
  display_name: string
  object_kind: string
  object_type: string
  lifecycle_state: string | null
  effective_from: string | null
  effective_to: string | null
  depth: number
  directions: MetadataGraphTraversalDirection[]
}

export type MetadataGraphEdge = {
  link: string
  link_definition: string
  connection_name: string
  source: string
  target: string
  forward_label: string
  inverse_label: string
  qualifier: string | null
  effective_from: string | null
  effective_to: string | null
  version_behavior: 'Reference' | 'Versioned Dependency'
  dependent_endpoint: 'Source' | 'Target' | null
  dependent_revision: string | null
  provider_revision: string | null
  traversed_as: Array<'upstream' | 'downstream'>
}

export type MetadataGraphPath = {
  destination: string
  direction: 'upstream' | 'downstream'
  depth: number
  nodes: string[]
  steps: Array<{
    link: string
    link_definition: string
    from: string
    to: string
    label: string
    canonical_source: string
    canonical_target: string
  }>
}

export type MetadataGraph = {
  root: string
  direction: MetadataGraphDirection
  bounds: {
    max_depth: number
    node_limit: number
    hard_max_depth: number
    hard_node_limit: number
    truncated: boolean
    truncation_reasons: Array<'max_depth' | 'node_limit'>
  }
  summary: {
    affected_nodes: number
    connection_count: number
    path_count: number
    max_depth_reached: number
    upstream_count: number
    downstream_count: number
    by_kind: Array<{ object_kind: string; count: number }>
    by_depth: Array<{ depth: number; count: number }>
    by_relationship: Array<{ link_definition: string; label: string; count: number }>
  }
  nodes: MetadataGraphNode[]
  edges: MetadataGraphEdge[]
  paths: MetadataGraphPath[]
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

export async function listObjectTypes(objectKinds?: string[]) {
  const kinds = objectKinds?.length ? objectKinds : (await listKinds()).map((kind) => kind.name)
  const pages = await Promise.all(
    kinds.map((objectKind) =>
      collectBounded<ObjectTypeRow>(`${NS}.object_type_api.list_object_types`, {
        object_kind: objectKind,
      }),
    ),
  )
  return pages.flat()
}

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

export async function listLinkDefinitions() {
  const rows = await list<LinkDefinitionRow>('BankLinkDefinition', {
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
  return rows.filter((definition) =>
    !isContextRelationship({ link_definition: definition.name }),
  )
}

export const getLinkDefinition = (
  linkCode: string,
  definition: 'current' | 'published' | 'draft' = 'current',
) =>
  query<LinkDefinitionAggregate>(`${NS}.link_definition_api.get_link_definition`, {
    link_code: linkCode,
    definition,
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

export const exploreMetadataGraph = (
  node: string,
  direction: MetadataGraphDirection = 'both',
  maxDepth = 3,
  nodeLimit = 100,
) =>
  query<MetadataGraph>(`${NS}.api.intelligence.explore_metadata_graph`, {
    node,
    direction,
    max_depth: maxDepth,
    node_limit: nodeLimit,
  })

export const listChangeSets = () => query<ChangeSet[]>(`${NS}.api.versioning.list_change_sets`)

export const getChangeSet = (name: string) =>
  query<ChangeSet>(`${NS}.api.versioning.get_change_set`, { name })

export const listSupportedInvestigations = (contextNode?: string) =>
  query<{ items: InvestigationCapability[]; context_supported: boolean }>(
    `${NS}.api.investigations.list_supported`,
    { context_node: contextNode },
  )

export const listInvestigationAccounts = (offerNode: string) =>
  query<{ strategy: string; items: InvestigationAccount[] }>(
    `${NS}.api.investigations.list_accounts`,
    { offer_node: offerNode },
  )

export const runInvestigation = (input: {
  offer_node: string
  account_ref: string
  as_of: string
  question: string
}) => command<InvestigationRun>(`${NS}.api.investigations.run`, input)

export const getInvestigation = (runName: string) =>
  query<InvestigationRun>(`${NS}.api.investigations.get`, { run_name: runName })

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

async function collectBounded<T>(
  method: string,
  params: Record<string, string | number | undefined> = {},
) {
  const rows: T[] = []
  let cursor: string | undefined

  do {
    const result = await query<T[] | { items: T[]; next_cursor?: string | null }>(method, {
      ...params,
      cursor,
      page_size: 100,
    })
    if (Array.isArray(result)) return result
    rows.push(...(result.items ?? []))
    cursor = result.next_cursor || undefined
  } while (cursor)

  return rows
}

/** Bank-configurable classification dimensions. */
export async function listClassificationSchemes(options: {
  states?: ClassificationState[]
} = {}) {
  return collectBounded<ClassificationSchemeRow>(`${NS}.api.classifications.list_schemes`, {
    states: options.states?.length ? JSON.stringify(options.states) : undefined,
  })
}

/** Values belonging to one or every classification dimension. */
export async function listClassificationValues(options: {
  scheme?: string
  states?: ClassificationState[]
  includeUsageCounts?: boolean
} = {}) {
  return collectBounded<ClassificationValueRow>(`${NS}.api.classifications.list_values`, {
    scheme: options.scheme,
    states: options.states?.length ? JSON.stringify(options.states) : undefined,
    include_usage_counts: options.includeUsageCounts === false ? 0 : 1,
  })
}

export const getClassificationScheme = (scheme: string) =>
  query<ClassificationSchemeRow & { values: ClassificationValueRow[] }>(
    `${NS}.api.classifications.get_scheme`,
    { scheme },
  )

export const listClassificationValueUsage = (
  value: string,
  scope: 'active' | 'draft' | 'history' = 'active',
  cursor?: string,
) =>
  query<ClassificationValueUsage>(`${NS}.api.classifications.list_value_usage`, {
    value,
    scope,
    cursor,
    page_size: 50,
  })

export const saveClassificationScheme = (input: {
  name?: string
  scheme_code: string
  label: string
  description?: string
  display_order?: number
  expected_modified?: string
}) => command<ClassificationSchemeRow>(`${NS}.api.classifications.save_scheme`, input)

export const activateClassificationScheme = (scheme: string, expectedModified?: string) =>
  command<ClassificationSchemeRow>(`${NS}.api.classifications.activate_scheme`, {
    scheme,
    expected_modified: expectedModified,
  })

export const deprecateClassificationScheme = (scheme: string, expectedModified?: string) =>
  command<ClassificationSchemeRow>(`${NS}.api.classifications.deprecate_scheme`, {
    scheme,
    expected_modified: expectedModified,
  })

export const saveClassificationValue = (input: {
  name?: string
  scheme: string
  value_code: string
  label: string
  description?: string
  display_order?: number
  expected_modified?: string
}) => command<ClassificationValueRow>(`${NS}.api.classifications.save_value`, input)

export const activateClassificationValue = (value: string, expectedModified?: string) =>
  command<ClassificationValueRow>(`${NS}.api.classifications.activate_value`, {
    value,
    expected_modified: expectedModified,
  })

export const deprecateClassificationValue = (value: string, expectedModified?: string) =>
  command<ClassificationValueRow>(`${NS}.api.classifications.deprecate_value`, {
    value,
    expected_modified: expectedModified,
  })

export const getObjectClassifications = (node: string) =>
  query<ObjectClassifications>(`${NS}.api.classifications.get_object_classifications`, { node })

export const setObjectClassificationValues = (
  node: string,
  scheme: string,
  values: string[],
) =>
  command<ObjectClassifications>(`${NS}.api.classifications.set_object_classification_values`, {
    node,
    scheme,
    values: JSON.stringify(values),
  })

/** Saved presentation lenses. Authorization remains a separate server boundary. */
export async function listAudienceLenses() {
  return collectBounded<AudienceLensRow>(`${NS}.api.metadata_governance.list_lenses`)
}

/** Bank-owned audience definitions used by lenses and object applicability. */
export async function listAudiences() {
  return collectBounded<AudienceConfigurationRow>(
    `${NS}.api.metadata_governance.list_audiences`,
  )
}

/** Bank-owned capability definitions attached to business objects. */
export async function listBusinessCapabilities() {
  return collectBounded<CapabilityConfigurationRow>(
    `${NS}.api.metadata_governance.list_capabilities`,
  )
}

export async function listMetadataPolicies() {
  return collectBounded<MetadataPolicyRow>(
    `${NS}.api.metadata_governance.list_metadata_policies`,
  )
}

export const getObjectAudiences = (node: string) =>
  query<ObjectAudienceApplicability>(
    `${NS}.api.metadata_governance.get_object_audiences`,
    { node, page_size: 100 },
  )

export const getObjectTypeContexts = (objectType: string) =>
  query<ObjectTypeContexts>(`${NS}.api.metadata_governance.get_object_type_contexts`, {
    object_type: objectType,
  })

export const getObjectContexts = (node: string) =>
  query<ObjectContexts>(`${NS}.api.metadata_governance.get_object_contexts`, { node })

/** Compatibility read for deployments predating saved, composable lenses. */
export async function listLegacyAudienceLenses() {
  const rows: AudienceLensRow[] = []
  let cursor: string | undefined

  do {
    const result = await query<
      | AudienceConfigurationRow[]
      | { items: AudienceConfigurationRow[]; next_cursor?: string | null }
    >(`${NS}.api.landscape.list_audience_lenses`, { cursor, page_size: 100 })
    const page = Array.isArray(result) ? result : result.items ?? []
    rows.push(
      ...page.map((row, index) => ({
        name: row.audience || row.name,
        label: row.label || row.name,
        description: row.description,
        audiences: [{ name: row.audience || row.name, label: row.label || row.name }],
        match_mode: 'ANY' as const,
        enabled: true,
        display_order: index,
      })),
    )
    if (Array.isArray(result)) return rows
    cursor = result.next_cursor || undefined
  } while (cursor)

  return rows
}

export function getLandscapeSnapshot(input: {
  audience?: string
  lens?: string
  audiences?: string[]
  matchMode?: LensMatchMode
  objectKinds?: string[]
  objectTypes?: string[]
  classificationValues?: string[]
  search?: string
  lifecycleStates?: string[]
  effectiveOn?: string
  cursor?: string
  pageSize?: number
} = {}) {
  return query<LandscapeSnapshot>(`${NS}.api.landscape.get_landscape_snapshot`, {
    audience: input.audience,
    lens: input.lens,
    audiences: input.audiences?.length ? JSON.stringify(input.audiences) : undefined,
    match_mode: input.matchMode,
    object_kinds: input.objectKinds?.length ? JSON.stringify(input.objectKinds) : undefined,
    object_types: input.objectTypes?.length ? JSON.stringify(input.objectTypes) : undefined,
    classification_values: input.classificationValues?.length
      ? JSON.stringify(input.classificationValues)
      : undefined,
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

export const getObjectType = (
  objectKind: string,
  name: string,
  definition: 'current' | 'published' | 'draft' = 'current',
) =>
  query<ObjectTypeAggregate>(`${NS}.object_type_api.get_object_type`, {
    object_kind: objectKind,
    name,
    definition,
  })

/* ---------- commands ---------- */

export const saveAudienceLens = (input: {
  name?: string
  label: string
  description?: string
  audiences: string[]
  match_mode: LensMatchMode
  enabled?: boolean
  display_order?: number
}) =>
  command<AudienceLensRow>(`${NS}.api.metadata_governance.save_lens`, {
    ...input,
    audiences: JSON.stringify(input.audiences),
  })

export const deleteAudienceLens = (name: string) =>
  command<{ name: string; deleted: boolean }>(
    `${NS}.api.metadata_governance.delete_lens`,
    { name },
  )

export const saveMetadataPolicy = (input: {
  name?: string
  label: string
  description?: string
  category?: Exclude<MetadataPolicyCategory, 'PLATFORM_INVARIANT'>
  policy_type: MetadataPolicyType
  severity?: MetadataPolicySeverity
  enabled?: boolean
  scope_level?: MetadataPolicyScopeLevel
  object_kind?: string
  object_type?: string
  field_key?: string
  link_definition?: string
  direction?: 'SOURCE' | 'TARGET' | 'EITHER'
  minimum_count?: number
  lifecycle_states?: string[]
  require_effective_from?: boolean
  require_effective_to?: boolean
}) =>
  command<MetadataPolicyRow>(`${NS}.api.metadata_governance.save_metadata_policy`, {
    ...input,
    lifecycle_states: input.lifecycle_states?.length
      ? JSON.stringify(input.lifecycle_states)
      : undefined,
  })

export const deleteMetadataPolicy = (name: string) =>
  command<{ name: string; deleted: boolean }>(
    `${NS}.api.metadata_governance.delete_metadata_policy`,
    { name },
  )

export const evaluateMetadata = (node: string, revision?: string) =>
  query<MetadataEvaluation>(`${NS}.api.metadata_governance.evaluate_metadata`, {
    node,
    revision,
  })

export const setObjectAudiences = (node: string, audiences: string[]) =>
  command<ObjectAudienceApplicability>(
    `${NS}.api.metadata_governance.set_object_audiences`,
    { node, audiences: JSON.stringify(audiences) },
  )

export const setObjectTypeContext = (
  objectType: string,
  contextKey: ManagedContextKey,
  input: { supported: boolean; required: boolean; maximum_count?: number | null },
) =>
  command<ObjectTypeContexts>(`${NS}.api.metadata_governance.set_object_type_context`, {
    object_type: objectType,
    context_key: contextKey,
    supported: input.supported,
    required: input.required,
    maximum_count: input.maximum_count ?? '',
  })

export const setObjectContext = (
  node: string,
  contextKey: ManagedContextKey,
  values: string[],
) =>
  command<ObjectContexts>(`${NS}.api.metadata_governance.set_object_context`, {
    node,
    context_key: contextKey,
    values: JSON.stringify(values),
  })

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

export const setObjectTypeClassificationRule = (input: {
  object_kind: string
  name: string
  expected_modified: string
  rule_id?: string
  scheme: string
  minimum_count: number
  maximum_count?: number | null
  display_order?: number
  enabled?: boolean
}) =>
  command<ObjectTypeAggregate>(`${NS}.object_type_api.set_classification_rule`, {
    ...input,
    maximum_count: input.maximum_count === undefined ? '' : input.maximum_count,
  })

export const deleteObjectTypeClassificationRule = (input: {
  object_kind: string
  name: string
  expected_modified: string
  rule_id: string
}) => command<ObjectTypeAggregate>(`${NS}.object_type_api.delete_classification_rule`, input)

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
