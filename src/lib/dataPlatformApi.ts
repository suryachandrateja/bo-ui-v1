/**
 * Read-only client for the governed data-configuration workspace.
 *
 * This deliberately lives outside the metadata command client. Data Platform
 * definitions are owned by the ledger_data_configuration Frappe app and the
 * browser only receives configuration, versions, profiles, and external
 * delivery pointers. Bank rows are never part of this contract.
 */

import { command, query } from './client'

const NS = 'ledger_data_configuration.api.workspace'

export type DefinitionState = 'Draft' | 'Published' | 'Retired'

export type DefinitionSummary = {
  name: string
  code: string
  label: string
  version: number
  state: DefinitionState
  grain?: string | null
  description?: string | null
  modified?: string | null
  checksum?: string | null
}

export type MetadataReference = {
  name?: string
  code?: string
  reference_code?: string
  label?: string
  target_doctype?: string
  target?: string
  display_label?: string
  object_kind?: string | null
  object_type?: string | null
  pinned_revision?: string | null
  pinned_content_revision?: string | null
  metadata_revision?: string | null
  metadata_content_revision?: string | null
  metadata_checksum?: string | null
}

export type SourceSummary = DefinitionSummary & {
  connector_type?: string | null
  data_format?: string | null
  field_count?: number
  binding_count?: number
  fabricated?: boolean | 0 | 1
}

export type BindingSummary = DefinitionSummary & {
  data_source?: string | null
  entity_code?: string | null
}

export type DecisionSummary = DefinitionSummary & {
  decision_kind?: string | null
  hit_policy?: string | null
  input_count?: number
  test_count?: number
}

export type ReadinessCheck = {
  code: string
  label: string
  passed: boolean
  detail?: string | null
}

export type ProductSummary = DefinitionSummary & {
  question?: string | null
  execution_mode?: string | null
  ready_for_ask?: boolean | 0 | 1
  blocker_count?: number
  scope?: MetadataReference | null
  readiness?: {
    ready: boolean
    ask_enabled: boolean
    checks: ReadinessCheck[]
    blockers: string[]
  }
}

export type RelationSummary = {
  name: string
  code: string
  label: string
  version: number
  state: DefinitionState
  relation_kind?: string | null
  from_label?: string | null
  from_code?: string | null
  to_label?: string | null
  to_code?: string | null
  cardinality?: string | null
}

export type DeliverySummary = {
  name: string
  source?: string | null
  source_code?: string | null
  source_label?: string | null
  external_uri?: string | null
  checksum?: string | null
  state?: string | null
  coverage_start?: string | null
  coverage_end?: string | null
  record_count?: number | null
  fabricated?: boolean | 0 | 1
}

export type DataPlatformOverview = {
  boundary: {
    fabricated: boolean
    rows_retained: boolean
    statement: string
  }
  summary: {
    sources: number
    bindings: number
    relations: number
    decisions: number
    products: number
    published: number
  }
  sources: SourceSummary[]
  bindings: BindingSummary[]
  decisions: DecisionSummary[]
  products: ProductSummary[]
  relations: RelationSummary[]
  deliveries: DeliverySummary[]
  metadata_references: MetadataReference[]
}

export type SourceField = {
  field_name: string
  label?: string | null
  data_type: string
  nullable?: boolean | 0 | 1
  key_order?: number | null
  classification?: string | null
  synthetic_example?: string | null
  description?: string | null
}

export type FieldMapping = {
  source_field: string
  logical_field: string
  mapping_kind?: string | null
  output_type?: string | null
  code_map?: string | null
  metadata_reference?: MetadataReference | null
  required?: boolean | 0 | 1
  classification?: string | null
}

export type SourceBinding = DefinitionSummary & {
  entity_code?: string | null
  data_source?: string | null
  metadata_scope?: MetadataReference | null
  mappings: FieldMapping[]
}

export type DataSourceDetail = SourceSummary & {
  external_locator_pattern?: string | null
  fields: SourceField[]
  bindings: SourceBinding[]
  relations: RelationSummary[]
  deliveries: DeliverySummary[]
}

export type DecisionInput = {
  input_name: string
  label?: string | null
  source_binding?: string | null
  source_field?: string | null
  data_type?: string | null
  required?: boolean | 0 | 1
}

export type DecisionTest = {
  test_name?: string | null
  label?: string | null
  inputs?: string | null
  expected_output?: string | null
  status?: string | null
}

export type DecisionDetail = DecisionSummary & {
  dmn_xml?: string | null
  inputs: DecisionInput[]
  tests: DecisionTest[]
  used_by: ProductSummary[]
}

export type ProductInput = {
  role: string
  definition_doctype: string
  definition_name: string
  pinned_checksum?: string | null
  required?: boolean | 0 | 1
}

export type OutputField = {
  field_name: string
  label?: string | null
  data_type?: string | null
  description?: string | null
}

export type DataProductDetail = ProductSummary & {
  inputs: ProductInput[]
  outputs: OutputField[]
  readiness: {
    ready: boolean
    ask_enabled: boolean
    checks: ReadinessCheck[]
    blockers: string[]
  }
  last_run?: {
    name: string
    status: string
    as_of?: string | null
    completed_at?: string | null
    external_result_uri?: string | null
    result_count?: number | null
    lineage_hash?: string | null
  } | null
}

export type RuleDataType = 'string' | 'number' | 'boolean' | 'date' | 'date and time'
export type RuleKind = 'Rule' | 'Rollup' | 'Measure'
export type RuleCardinality = 'One' | 'Many'

export type RuleEngineMetadata = {
  id?: string | null
  profile?: string | null
  version?: string | null
  evaluator?: string | null
  language_profile?: string | null
  authoring_only?: boolean | 0 | 1 | null
  executable?: boolean | 0 | 1 | null
  limitations?: string[]
}

export type RuleInputContract = {
  input_name: string
  label: string
  data_type: RuleDataType | string
  cardinality?: RuleCardinality | null
  required: boolean | 0 | 1
  nullable?: boolean | 0 | 1
  description?: string | null
}

export type RuleOutputContract = {
  output_name: string
  label: string
  data_type: RuleDataType | string
  cardinality?: RuleCardinality | null
  nullable?: boolean | 0 | 1
  expression?: string | null
  grain?: string | null
  description?: string | null
}

export type RuleTestScenario = {
  case_name: string
  description?: string | null
  inputs: Record<string, unknown>
  expected: Record<string, unknown>
}

export type RuleTestCaseResult = {
  case_name: string
  passed: boolean
  expected: Record<string, unknown> | unknown
  actual: Record<string, unknown> | unknown
  error?: string | null
  duration_ms?: number | null
}

export type RuleTestRun = {
  engine_profile?: string | null
  engine?: RuleEngineMetadata | null
  summary: { total: number; passed: number; failed: number }
  cases: RuleTestCaseResult[]
}

export type RuleUsage = {
  name: string
  label: string
  application_code?: string | null
  state?: DefinitionState | null
  version?: number | null
  pinned_rule?: string | null
  pinned_rule_checksum?: string | null
  current_rule_checksum?: string | null
  upgrade_available?: boolean | 0 | 1
  context_label?: string | null
  regression_summary?: RuleTestRun['summary'] | null
}

export type RuleCatalogRow = DefinitionSummary & {
  contract_revision?: number | null
  legacy?: boolean
  kind: RuleKind | string
  expression: string
  engine_profile?: string | null
  engine?: RuleEngineMetadata | null
  inputs: RuleInputContract[]
  outputs: RuleOutputContract[]
  test_summary: RuleTestRun['summary']
  used_by_count: number | null
}

export type RuleCatalog = {
  schema_version?: string | null
  rules: RuleCatalogRow[]
}

export type RuleDetail = RuleCatalogRow & {
  feel_expression: string
  tests: RuleTestScenario[]
  test_results: RuleTestCaseResult[]
  used_by: RuleUsage[]
  modified?: string | null
  capabilities?: {
    can_edit?: boolean
    can_test?: boolean
    can_publish?: boolean
    can_create_version?: boolean
    can_apply?: boolean
    reasons?: string[]
  }
}

export type RuleDraft = {
  name?: string | null
  modified?: string | null
  contract_revision?: number | null
  decision_code: string
  label: string
  version: number
  description?: string | null
  decision_kind: RuleKind | string
  grain?: string | null
  hit_policy?: string | null
  feel_expression: string
  inputs: RuleInputContract[]
  outputs: RuleOutputContract[]
  tests: RuleTestScenario[]
}

export type RuleBuilderBinding = {
  name: string
  label: string
  version?: number | null
  state?: DefinitionState | null
  checksum?: string | null
  grain?: string | null
  fields: Array<{
    field_name: string
    label: string
    data_type: string
    cardinality?: RuleCardinality | null
    nullable?: boolean | 0 | 1
  }>
}

export type RuleBuilderUpstreamApplication = {
  name: string
  application_code?: string | null
  label: string
  version?: number | null
  state?: DefinitionState | null
  checksum?: string | null
  grain?: string | null
  outputs: RuleOutputContract[]
}

export type RuleBuilderContext = {
  data_types: string[]
  decision_kinds: string[]
  hit_policies: string[]
  mapping_kinds: string[]
  decision?: RuleDraft | null
  published_rules: RuleCatalogRow[]
  bindings: RuleBuilderBinding[]
  metadata_references: MetadataReference[]
  engine_profile?: string | null
  engine?: RuleEngineMetadata | null
  upstream_applications?: RuleBuilderUpstreamApplication[]
  capabilities?: RuleDetail['capabilities']
}

export type RuleTraceEntry = {
  step?: string | null
  expression?: string | null
  value?: unknown
  detail?: string | null
}

export type RuleEvaluation = {
  rule?: { name?: string; checksum?: string; engine_profile?: string }
  engine?: RuleEngineMetadata | null
  outputs: Record<string, unknown>
  trace: Array<RuleTraceEntry | string>
  duration_ms?: number | null
  errors: Array<{ code?: string; message: string; position?: number | null } | string>
}

export type RuleApplicationMapping = {
  input_name: string
  mapping_kind: string
  source_binding?: string | null
  source_binding_checksum?: string | null
  source_field?: string | null
  constant_value?: unknown
  upstream_application?: string | null
  upstream_application_checksum?: string | null
  upstream_output?: string | null
  metadata_reference?: string | null
  metadata_revision?: string | null
  metadata_content_revision?: string | null
  metadata_checksum?: string | null
  grain_bridge?: string | null
}

export type RuleApplicationTestScenario = {
  case_name: string
  description?: string | null
  context: Record<string, unknown>
  expected: Record<string, unknown>
}

export type RuleApplicationOutputMapping = {
  rule_output: string
  contextual_name: string
  contextual_label?: string | null
}

export type RuleApplicationDraft = {
  name?: string | null
  modified?: string | null
  contract_revision?: number | null
  application_code: string
  label: string
  version: number
  description?: string | null
  rule: string
  pinned_rule_checksum?: string | null
  context_binding?: string | null
  context_binding_version?: number | null
  context_binding_checksum?: string | null
  grain: string
  context_label: string
  contextual_output_name?: string | null
  contextual_output_label?: string | null
  output_mappings?: RuleApplicationOutputMapping[]
  mappings: RuleApplicationMapping[]
  tests?: RuleApplicationTestScenario[]
}

export type RuleApplication = RuleApplicationDraft & {
  state: DefinitionState
  rule_label?: string | null
  rule_version?: number | null
  current_rule_checksum?: string | null
  upgrade_available?: boolean | 0 | 1
  test_summary?: RuleTestRun['summary'] | null
  test_results?: RuleTestCaseResult[]
  engine?: RuleEngineMetadata | null
  checksum?: string | null
  regression_summary?: RuleTestRun['summary'] | null
  capabilities?: {
    can_edit?: boolean
    can_test?: boolean
    can_publish?: boolean
    can_upgrade?: boolean
    can_create_version?: boolean
    reasons?: string[]
  }
}

export type RuleApplicationEdge = {
    from_application: string
    from_label?: string | null
    from_version?: number | null
    from_checksum?: string | null
    from_output?: string | null
    to_application: string
    to_label?: string | null
    to_version?: number | null
    to_input?: string | null
}

export type RuleUsedBy = {
  applications: RuleUsage[]
  upstream_edges?: RuleApplicationEdge[]
  downstream_edges?: RuleApplicationEdge[]
  dag_paths?: string[][]
  products?: Array<{
    name: string
    code?: string | null
    label: string
    version?: number | null
    state?: DefinitionState | null
    application?: string | null
    application_version?: number | null
    pinned_application_checksum?: string | null
  }>
  transitive_complete?: boolean | 0 | 1 | null
  versions?: Array<{
    name: string
    version: number
    state: DefinitionState
    checksum?: string | null
    modified?: string | null
  }>
}

type RawDefinition = {
  name: string
  code: string
  label: string
  version: number
  state: DefinitionState
  description?: string | null
  checksum?: string | null
  [key: string]: unknown
}

type RawReadiness = {
  ready: boolean
  ask_enabled: boolean
  checks: Array<{ code: string; label: string; passed: boolean }>
  blockers: string[]
}

type RawDelivery = {
  name?: string
  delivery_id?: string
  data_source?: string | null
  status?: string | null
  fabricated_data?: boolean | 0 | 1
  external_uri?: string | null
  coverage_start?: string | null
  coverage_end?: string | null
  row_count?: number | null
  content_checksum?: string | null
}

type RawOverview = {
  boundary: DataPlatformOverview['boundary']
  summary: DataPlatformOverview['summary']
  sources: RawDefinition[]
  bindings: RawDefinition[]
  relations: RawDefinition[]
  decisions: RawDefinition[]
  products: Array<RawDefinition & { readiness?: RawReadiness }>
  deliveries: RawDelivery[]
  metadata_references?: Array<{
    name: string
    reference_code?: string
    label?: string
    target_doctype?: string
    target_name?: string
    display_label?: string
    object_kind?: string | null
    object_type?: string | null
    pinned_revision?: string | null
    pinned_content_revision?: string | null
    metadata_revision?: string | null
    metadata_content_revision?: string | null
    metadata_checksum?: string | null
  }>
}

type RawSourceDetail = RawDefinition & {
  connector_type?: string | null
  data_format?: string | null
  external_locator_pattern?: string | null
  grain?: string | null
  fabricated_data?: boolean | 0 | 1
  fields?: SourceField[]
  deliveries?: RawDelivery[]
}

type RawDecisionDetail = RawDefinition & {
  decision_kind?: string | null
  grain?: string | null
  hit_policy?: string | null
  dmn_xml?: string | null
  inputs?: Array<{
    input_name: string
    label?: string | null
    source_binding?: string | null
    logical_field?: string | null
    data_type?: string | null
    required?: boolean | 0 | 1
  }>
  tests?: Array<{
    case_name?: string | null
    inputs_json?: string | null
    expected_json?: string | null
    description?: string | null
  }>
}

type RawProductDetail = RawDefinition & {
  question?: string | null
  metadata_scope?: string | null
  grain?: string | null
  execution_mode?: string | null
  inputs?: ProductInput[]
  outputs?: OutputField[]
  readiness: RawReadiness
}

function definition(row: RawDefinition): DefinitionSummary {
  return {
    name: row.name,
    code: row.code,
    label: row.label,
    version: row.version,
    state: row.state,
    description: row.description,
    checksum: row.checksum,
  }
}

function readiness(value?: RawReadiness) {
  return {
    ready: Boolean(value?.ready),
    ask_enabled: Boolean(value?.ask_enabled),
    checks: (value?.checks ?? []).map((check) => ({ ...check, passed: Boolean(check.passed) })),
    blockers: value?.blockers ?? [],
  }
}

function delivery(row: RawDelivery): DeliverySummary {
  return {
    name: row.name || row.delivery_id || 'Unnamed delivery',
    source: row.data_source,
    source_code: row.data_source,
    external_uri: row.external_uri,
    checksum: row.content_checksum,
    state: row.status,
    coverage_start: row.coverage_start,
    coverage_end: row.coverage_end,
    record_count: row.row_count,
    fabricated: Boolean(row.fabricated_data),
  }
}

function normalizeOverview(raw: RawOverview): DataPlatformOverview {
  const sources: SourceSummary[] = (raw.sources ?? []).map((row) => ({
    ...definition(row),
    connector_type: row.connector_type as string | null | undefined,
    data_format: row.data_format as string | null | undefined,
    grain: row.grain as string | null | undefined,
    fabricated: Boolean(row.fabricated_data),
  }))
  const bindings: BindingSummary[] = (raw.bindings ?? []).map((row) => ({
    ...definition(row),
    data_source: row.data_source as string | null | undefined,
    entity_code: row.entity_code as string | null | undefined,
    grain: row.grain as string | null | undefined,
  }))
  for (const source of sources) {
    source.binding_count = bindings.filter((binding) => binding.data_source === source.name).length
  }
  const relations: RelationSummary[] = (raw.relations ?? []).map((row) => ({
    ...definition(row),
    relation_kind: row.relation_kind as string | null | undefined,
    from_label: row.from_binding as string | null | undefined,
    from_code: row.from_field as string | null | undefined,
    to_label: (row.to_binding || row.metadata_reference) as string | null | undefined,
    to_code: row.to_field as string | null | undefined,
    cardinality: row.cardinality as string | null | undefined,
  }))
  const decisions: DecisionSummary[] = (raw.decisions ?? []).map((row) => ({
    ...definition(row),
    decision_kind: row.decision_kind as string | null | undefined,
    grain: row.grain as string | null | undefined,
    hit_policy: row.hit_policy as string | null | undefined,
  }))
  const products: ProductSummary[] = (raw.products ?? []).map((row) => {
    const productReadiness = readiness(row.readiness)
    return {
      ...definition(row),
      grain: row.grain as string | null | undefined,
      execution_mode: row.execution_mode as string | null | undefined,
      ready_for_ask: productReadiness.ask_enabled,
      blocker_count: productReadiness.blockers.length,
      readiness: productReadiness,
      scope: row.metadata_scope
        ? { target: String(row.metadata_scope), display_label: String(row.metadata_scope) }
        : null,
    }
  })
  return {
    boundary: raw.boundary,
    summary: raw.summary,
    sources,
    bindings,
    relations,
    decisions,
    products,
    deliveries: (raw.deliveries ?? []).map(delivery),
    metadata_references: (raw.metadata_references ?? []).map((reference) => ({
      name: reference.name,
      code: reference.reference_code,
      label: reference.label,
      target_doctype: reference.target_doctype,
      target: reference.target_name,
      display_label: reference.display_label,
      object_kind: reference.object_kind,
      object_type: reference.object_type,
      pinned_revision: reference.pinned_revision,
      pinned_content_revision: reference.pinned_content_revision,
      metadata_revision: reference.metadata_revision ?? reference.pinned_revision,
      metadata_content_revision: reference.metadata_content_revision ?? reference.pinned_content_revision,
      metadata_checksum: reference.metadata_checksum,
    })),
  }
}

export async function getOverview() {
  return normalizeOverview(await query<RawOverview>(`${NS}.get_overview`))
}

export async function getSource(source: string): Promise<DataSourceDetail> {
  const [raw, overview] = await Promise.all([
    query<RawSourceDetail>(`${NS}.get_source`, { source }),
    getOverview(),
  ])
  const bindings = overview.bindings.filter((binding) => binding.data_source === raw.name)
  const bindingNames = new Set(bindings.map((binding) => binding.name))
  return {
    ...definition(raw),
    connector_type: raw.connector_type,
    data_format: raw.data_format,
    external_locator_pattern: raw.external_locator_pattern,
    grain: raw.grain,
    fabricated: Boolean(raw.fabricated_data),
    fields: raw.fields ?? [],
    bindings: bindings.map((binding) => ({ ...binding, mappings: [] })),
    relations: overview.relations.filter((relation) =>
      bindingNames.has(relation.from_label ?? '') || bindingNames.has(relation.to_label ?? ''),
    ),
    deliveries: (raw.deliveries ?? []).map(delivery),
  }
}

export async function getDecision(decisionName: string): Promise<DecisionDetail> {
  const raw = await query<RawDecisionDetail>(`${NS}.get_decision`, { decision: decisionName })
  return {
    ...definition(raw),
    decision_kind: raw.decision_kind,
    grain: raw.grain,
    hit_policy: raw.hit_policy,
    dmn_xml: raw.dmn_xml,
    inputs: (raw.inputs ?? []).map((input) => ({
      input_name: input.input_name,
      label: input.label,
      source_binding: input.source_binding,
      source_field: input.logical_field,
      data_type: input.data_type,
      required: input.required,
    })),
    tests: (raw.tests ?? []).map((test) => ({
      test_name: test.case_name,
      label: test.case_name,
      inputs: test.inputs_json,
      expected_output: test.expected_json,
    })),
    used_by: [],
  }
}

export async function getProduct(productName: string): Promise<DataProductDetail> {
  const [raw, overview] = await Promise.all([
    query<RawProductDetail>(`${NS}.get_product`, { product: productName }),
    getOverview(),
  ])
  const productReadiness = readiness(raw.readiness)
  const scope = overview.metadata_references.find(
    (reference) => reference.name === raw.metadata_scope || reference.code === raw.metadata_scope,
  )
  return {
    ...definition(raw),
    question: raw.question,
    grain: raw.grain,
    execution_mode: raw.execution_mode,
    ready_for_ask: productReadiness.ask_enabled,
    blocker_count: productReadiness.blockers.length,
    scope: scope ?? (raw.metadata_scope
      ? { target: raw.metadata_scope, display_label: raw.metadata_scope }
      : null),
    inputs: raw.inputs ?? [],
    outputs: raw.outputs ?? [],
    readiness: productReadiness,
    last_run: null,
  }
}

type RawRuleTest = {
  case_name?: string | null
  test_name?: string | null
  description?: string | null
  inputs?: Record<string, unknown> | null
  inputs_json?: string | null
  expected?: Record<string, unknown> | null
  expected_json?: string | null
}

type RawRule = RawDefinition & {
  contract_revision?: number | null
  legacy?: boolean | 0 | 1 | null
  kind?: string | null
  decision_kind?: string | null
  grain?: string | null
  expression?: string | null
  feel_expression?: string | null
  engine_profile?: string | null
  engine?: RuleEngineMetadata | null
  inputs?: Array<Partial<RuleInputContract> & { logical_field?: string | null }>
  outputs?: Array<Partial<RuleOutputContract> & { field_name?: string | null; feel_expression?: string | null }>
  tests?: RawRuleTest[]
  test_summary?: Partial<RuleTestRun['summary']> | null
  test_results?: RuleTestCaseResult[]
  used_by?: RuleUsage[]
  used_by_count?: number | null
  modified?: string | null
  capabilities?: RuleDetail['capabilities']
}

function recordFromJson(value?: string | Record<string, unknown> | null) {
  if (!value) return {}
  if (typeof value === 'object') return value
  try {
    const parsed = JSON.parse(value)
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? parsed as Record<string, unknown>
      : {}
  } catch {
    return {}
  }
}

function normalizeRuleInput(input: RawRule['inputs'] extends Array<infer T> | undefined ? T : never): RuleInputContract {
  return {
    input_name: String(input.input_name || input.logical_field || ''),
    label: String(input.label || input.input_name || input.logical_field || ''),
    data_type: String(input.data_type || 'unspecified'),
    cardinality: input.cardinality === 'One' || input.cardinality === 'Many' ? input.cardinality : null,
    required: Boolean(input.required),
    nullable: input.nullable == null ? undefined : Boolean(input.nullable),
    description: input.description,
  }
}

function normalizeRuleOutput(output: RawRule['outputs'] extends Array<infer T> | undefined ? T : never): RuleOutputContract {
  return {
    output_name: String(output.output_name || output.field_name || ''),
    label: String(output.label || output.output_name || output.field_name || ''),
    data_type: String(output.data_type || 'unspecified'),
    cardinality: output.cardinality === 'One' || output.cardinality === 'Many' ? output.cardinality : null,
    nullable: output.nullable == null ? undefined : Boolean(output.nullable),
    expression: output.expression ?? output.feel_expression,
    grain: output.grain,
    description: output.description,
  }
}

function normalizeRuleTest(test: RawRuleTest): RuleTestScenario {
  return {
    case_name: String(test.case_name || test.test_name || 'Scenario'),
    description: test.description,
    inputs: recordFromJson(test.inputs || test.inputs_json),
    expected: recordFromJson(test.expected || test.expected_json),
  }
}

function normalizeRule(row: RawRule): RuleCatalogRow {
  const inputs = (row.inputs ?? []).map(normalizeRuleInput)
  const outputs = (row.outputs ?? []).map(normalizeRuleOutput)
  const testSummary = row.test_summary ?? {}
  const contractRevision = row.contract_revision ? Number(row.contract_revision) : null
  const legacy = row.legacy == null ? !contractRevision : Boolean(row.legacy)
  return {
    ...definition(row),
    contract_revision: contractRevision,
    legacy,
    kind: legacy ? 'Legacy v1' : String(row.kind || row.decision_kind || 'Rule'),
    grain: row.grain,
    expression: String(row.expression || row.feel_expression || ''),
    engine_profile: row.engine_profile,
    engine: row.engine,
    inputs,
    outputs,
    test_summary: {
      total: Number(testSummary.total ?? 0),
      passed: Number(testSummary.passed ?? 0),
      failed: Number(testSummary.failed ?? 0),
    },
    used_by_count: row.used_by_count == null
      ? Array.isArray(row.used_by) ? row.used_by.length : null
      : Number(row.used_by_count),
  }
}

export async function getRuleCatalog(params: {
  query?: string
  state?: string
  decisionKind?: string
} = {}): Promise<RuleCatalog> {
  const raw = await query<{ schema_version?: string; rules?: RawRule[] }>(`${NS}.get_rule_catalog`, {
    query: params.query,
    state: params.state,
    decision_kind: params.decisionKind,
  })
  return {
    schema_version: raw.schema_version,
    rules: (raw.rules ?? []).map(normalizeRule),
  }
}

export async function getRule(decisionName: string): Promise<RuleDetail> {
  const raw = await query<RawRule>(`${NS}.get_decision`, { decision: decisionName })
  const summary = normalizeRule(raw)
  return {
    ...summary,
    feel_expression: String(raw.feel_expression || raw.expression || ''),
    tests: (raw.tests ?? []).map(normalizeRuleTest),
    test_results: raw.test_results ?? [],
    used_by: raw.used_by ?? [],
    modified: raw.modified,
    capabilities: raw.capabilities,
  }
}

export async function getRuleBuilderContext(decision?: string): Promise<RuleBuilderContext> {
  const raw = await query<RuleBuilderContext & {
    decision?: (RuleDraft & RawRule & { code?: string; kind?: string; expression?: string }) | null
    evaluator?: string | null
    language_profile?: string | null
    authoring_only?: boolean | 0 | 1 | null
  }>(`${NS}.get_rule_builder_context`, { decision })
  const row = raw.decision
  const engine = raw.engine ?? (
    raw.evaluator || raw.language_profile
      ? { evaluator: raw.evaluator, language_profile: raw.language_profile, authoring_only: raw.authoring_only }
      : null
  )
  return {
    ...raw,
    data_types: raw.data_types ?? [],
    decision_kinds: raw.decision_kinds ?? [],
    hit_policies: raw.hit_policies ?? [],
    mapping_kinds: raw.mapping_kinds ?? [],
    decision: row ? {
      name: row.name,
      modified: row.modified,
      contract_revision: row.contract_revision == null ? null : Number(row.contract_revision),
      decision_code: String(row.decision_code || row.code || ''),
      label: String(row.label || ''),
      version: Number(row.version || 1),
      description: row.description,
      decision_kind: String(row.decision_kind || row.kind || 'Rule'),
      grain: String(row.grain || ''),
      hit_policy: String(row.hit_policy || 'Unique'),
      feel_expression: String(row.feel_expression || row.expression || ''),
      inputs: (row.inputs ?? []).map(normalizeRuleInput),
      outputs: (row.outputs ?? []).map(normalizeRuleOutput),
      tests: (row.tests ?? []).map(normalizeRuleTest),
    } : null,
    published_rules: (raw.published_rules ?? []).map((item) => normalizeRule(item as RawRule)),
    bindings: (raw.bindings ?? []).map((binding) => ({
      ...binding,
      fields: (binding.fields ?? []).map((field) => ({
        ...field,
        cardinality: field.cardinality === 'One' || field.cardinality === 'Many' ? field.cardinality : null,
        nullable: field.nullable == null ? undefined : Boolean(field.nullable),
      })),
    })),
    metadata_references: (raw.metadata_references ?? []).map((reference) => ({
      ...reference,
      code: reference.code ?? reference.reference_code,
      metadata_revision: reference.metadata_revision ?? reference.pinned_revision,
      metadata_content_revision: reference.metadata_content_revision ?? reference.pinned_content_revision,
    })),
    upstream_applications: (raw.upstream_applications ?? []).map((application) => ({
      ...application,
      outputs: (application.outputs ?? []).map(normalizeRuleOutput),
    })),
    engine,
  }
}

export async function saveRuleDraft(payload: RuleDraft): Promise<RuleDetail> {
  const raw = await command<RawRule>(`${NS}.save_rule_draft`, { payload })
  const summary = normalizeRule(raw)
  return {
    ...summary,
    feel_expression: String(raw.feel_expression || raw.expression || ''),
    tests: (raw.tests ?? []).map(normalizeRuleTest),
    test_results: raw.test_results ?? [],
    used_by: raw.used_by ?? [],
    modified: raw.modified,
    capabilities: raw.capabilities,
  }
}

export async function evaluateRule(payload: {
  decision?: string
  draft?: RuleDraft
  inputs: Record<string, unknown>
}) {
  const raw = await command<RuleEvaluation & {
    evaluator?: string | null
    language_profile?: string | null
    authoring_only?: boolean | 0 | 1 | null
  }>(`${NS}.evaluate_rule`, { payload })
  return {
    ...raw,
    outputs: raw.outputs ?? {},
    trace: raw.trace ?? [],
    errors: raw.errors ?? [],
    engine: raw.engine ?? (
      raw.evaluator || raw.language_profile
        ? { evaluator: raw.evaluator, language_profile: raw.language_profile, authoring_only: raw.authoring_only }
        : null
    ),
  }
}

export async function runRuleTests(payload: {
  decision?: string
  draft?: RuleDraft
  tests?: RuleTestScenario[]
}) {
  const raw = await command<RuleTestRun & {
    evaluator?: string | null
    language_profile?: string | null
    authoring_only?: boolean | 0 | 1 | null
  }>(`${NS}.run_rule_tests`, { payload })
  return {
    ...raw,
    summary: {
      total: Number(raw.summary?.total ?? 0),
      passed: Number(raw.summary?.passed ?? 0),
      failed: Number(raw.summary?.failed ?? 0),
    },
    cases: raw.cases ?? [],
    engine: raw.engine ?? (
      raw.evaluator || raw.language_profile
        ? { evaluator: raw.evaluator, language_profile: raw.language_profile, authoring_only: raw.authoring_only }
        : null
    ),
  }
}

export function getRuleUsedBy(decision: string) {
  return query<RuleUsedBy>(`${NS}.get_rule_used_by`, { decision })
}

export function getApplication(application: string) {
  return query<RuleApplication>(`${NS}.get_application`, { application })
}

export async function saveApplicationDraft(payload: RuleApplicationDraft) {
  return command<RuleApplication>(`${NS}.save_application_draft`, { payload })
}

export async function runApplicationTests(payload: {
  application?: string
  draft?: RuleApplicationDraft
  tests?: RuleApplicationTestScenario[]
}) {
  const raw = await command<RuleTestRun & {
    evaluator?: string | null
    language_profile?: string | null
    authoring_only?: boolean | 0 | 1 | null
  }>(`${NS}.run_application_tests`, { payload })
  return {
    ...raw,
    summary: {
      total: Number(raw.summary?.total ?? 0),
      passed: Number(raw.summary?.passed ?? 0),
      failed: Number(raw.summary?.failed ?? 0),
    },
    cases: raw.cases ?? [],
    engine: raw.engine ?? (
      raw.evaluator || raw.language_profile
        ? { evaluator: raw.evaluator, language_profile: raw.language_profile, authoring_only: raw.authoring_only }
        : null
    ),
  }
}

export async function publishDefinition(doctype: string, name: string) {
  return command<DefinitionSummary>(`${NS}.publish_definition`, { doctype, name })
}

export async function createNextVersion(doctype: string, name: string) {
  return command<DefinitionSummary>(`${NS}.create_next_version`, { doctype, name })
}
