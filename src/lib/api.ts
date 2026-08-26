/** The control plane's command surface, typed. */

import { command, list, query } from './client'

const NS = 'banking_dashboard'

export type Kind = { name: string; kind_name: string; enabled: 0 | 1; description?: string }

export type ObjectTypeRow = {
  name: string
  type_name: string
  object_kind: string
  definition_state: 'Draft' | 'Published' | 'Retired'
  generated_doctype?: string | null
  published_revision?: string | null
  modified: string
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

export type ContractField = {
  field_key: string
  label: string
  data_type: string
  required: boolean
  enabled: boolean
  repeatable: boolean
  source_layer: 'kind' | 'type' | 'object'
  overridden_by: string[]
}

export type ContentRevisionRow = {
  name: string
  revision_number: number
  content_state: 'Draft' | 'Published'
  type_revision: string
  base_revision?: string | null
  content_checksum?: string
  published_at?: string | null
  published_by?: string | null
}

export type ContentView = {
  node: string
  published: { revision: string; content: Record<string, unknown>; checksum: string } | null
  draft: { revision: string; content: Record<string, unknown>; checksum: string } | null
  contract: ContractField[]
  history: ContentRevisionRow[]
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
  readable_kinds: string[]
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
}

export type LinkDefinitionRow = {
  name: string
  link_name: string
  forward_label: string
  inverse_label: string
  definition_state: 'Draft' | 'Published'
  generated_doctype?: string | null
  enabled: 0 | 1
}

/* ---------- reads ---------- */

export const listKinds = () =>
  list<Kind>('BankObjectKind', {
    fields: ['name', 'kind_name', 'enabled', 'description'],
    orderBy: 'name asc',
  })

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
  })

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
    ],
    orderBy: 'name asc',
  })

export const listOpenDrafts = () =>
  list<ContentRevisionRow & { node: string; object_type: string; modified: string }>(
    'BankObjectContentRevision',
    {
      fields: ['name', 'node', 'object_type', 'revision_number', 'content_state', 'modified'],
      filters: { content_state: 'Draft' },
    },
  )

export const getContent = (node: string) => query<ContentView>(`${NS}.api.content.get_content`, { node })

export const traverse = (node: string) =>
  query<{ node: string; outbound: EdgeView[]; inbound: EdgeView[] }>(`${NS}.api.link.traverse`, { node })

export const previewImpact = (operation: string, subject: string) =>
  query<ImpactReport>(`${NS}.api.governance.preview_impact`, { operation, subject })

export const myCapabilities = () => query<Capabilities>(`${NS}.api.governance.my_capabilities`)

/* ---------- commands ---------- */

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
