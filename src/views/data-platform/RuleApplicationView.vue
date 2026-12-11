<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'

import DataPlatformNav from '../../components/data-platform/DataPlatformNav.vue'
import RuleApplicationTestEditor from '../../components/data-platform/RuleApplicationTestEditor.vue'
import Btn from '../../components/ui/Btn.vue'
import ChoiceSelect from '../../components/ui/ChoiceSelect.vue'
import Chip from '../../components/ui/Chip.vue'
import Panel from '../../components/ui/Panel.vue'
import { CommandError } from '../../lib/client'
import * as dataPlatform from '../../lib/dataPlatformApi'

const props = defineProps<{ decision?: string; application?: string }>()
const router = useRouter()
type AppError = { path: string; message: string; target: string }

const loading = ref(true)
const saving = ref(false)
const testing = ref(false)
const publishing = ref(false)
const versioning = ref(false)
const switchingRule = ref(false)
const loadError = ref('')
const actionError = ref('')
const testError = ref('')
const success = ref('')
const reconciliationNotice = ref('')
const context = ref<dataPlatform.RuleBuilderContext | null>(null)
const rule = ref<dataPlatform.RuleDetail | null>(null)
const application = ref<dataPlatform.RuleApplication | null>(null)
const draft = ref<dataPlatform.RuleApplicationDraft>(newDraft())
const testRun = ref<dataPlatform.RuleTestRun | null>(null)
const errors = ref<AppError[]>([])
const errorSummary = ref<HTMLElement | null>(null)
const cleanSignature = ref('')
const testedSignature = ref('')

const errorMap = computed(() => Object.fromEntries(errors.value.map((error) => [error.path, error.message])))
const mappingKindOptions = [
  { value: 'Field', label: 'Context field' },
  { value: 'Constant', label: 'Typed constant' },
  { value: 'Metadata Reference', label: 'Governed metadata reference' },
  { value: 'Upstream Application', label: 'Exact upstream Rule output' },
]
const isDirty = computed(() => signature() !== cleanSignature.value)
const exactPin = computed(() => draft.value.pinned_rule_checksum || '')
const pinResolves = computed(() => Boolean(
  exactPin.value
  && rule.value?.state === 'Published'
  && rule.value.checksum
  && exactPin.value === rule.value.checksum,
))
const selectedBinding = computed(() => context.value?.bindings.find((item) => item.name === draft.value.context_binding) ?? null)
const contextPinResolves = computed(() => Boolean(
  selectedBinding.value?.state === 'Published'
  && selectedBinding.value.checksum
  && selectedBinding.value.version != null
  && draft.value.context_binding_checksum
  && selectedBinding.value.checksum === draft.value.context_binding_checksum
  && draft.value.context_binding_version != null
  && selectedBinding.value.version === draft.value.context_binding_version,
))
const availableRuleVersion = computed(() => {
  if (!rule.value) return null
  return [...(context.value?.published_rules ?? [])]
    .filter((item) => (
      item.code === rule.value?.code
      && item.state === 'Published'
      && item.version > rule.value.version
      && Boolean(item.checksum)
    ))
    .sort((left, right) => right.version - left.version)[0] ?? null
})
const upgradeAvailable = computed(() => Boolean(application.value?.upgrade_available || availableRuleVersion.value))
const readOnly = computed(() => Boolean(application.value && application.value.state !== 'Draft'))
const canEditApplication = computed(() => application.value
  ? application.value.state === 'Draft' && application.value.capabilities?.can_edit === true
  : context.value?.capabilities?.can_apply === true)
const declaredEngine = computed(() => Boolean(
  (context.value?.engine?.evaluator || context.value?.engine?.id)
  && (context.value?.engine?.language_profile || context.value?.engine?.profile),
))
const canRunTests = computed(() => Boolean(
  application.value?.name
  && application.value.state === 'Draft'
  && application.value.capabilities?.can_test === true
  && declaredEngine.value,
))
const testsPassing = computed(() => {
  const summary = testRun.value?.summary
  return Boolean(summary?.total && summary.failed === 0 && summary.passed === summary.total && testedSignature.value === signature())
})
const canPublish = computed(() => Boolean(
  application.value?.state === 'Draft'
  && application.value.capabilities?.can_publish === true
  && testsPassing.value,
))
const capabilityReasons = computed(() => application.value?.capabilities?.reasons ?? context.value?.capabilities?.reasons ?? [])
const bindingOptions = computed(() => (context.value?.bindings ?? []).map((binding) => ({
  value: binding.name,
  label: `${binding.label} · v${binding.version ?? '?'} · ${shortChecksum(binding.checksum)}`,
  disabled: binding.state !== 'Published' || binding.version == null || !binding.checksum,
})))
const ruleVersionOptions = computed(() => {
  const rows = [...(context.value?.published_rules ?? [])]
  if (rule.value && !rows.some((item) => item.name === rule.value?.name)) rows.push(rule.value)
  return rows
    .filter((item) => item.code === rule.value?.code && item.state === 'Published' && item.checksum)
    .sort((left, right) => right.version - left.version)
    .map((item) => ({
      value: item.name,
      label: `${item.label} · v${item.version} · ${shortChecksum(item.checksum)}`,
    }))
})
const contextualOutputs = computed<dataPlatform.RuleOutputContract[]>(() => (rule.value?.outputs ?? []).map((output) => {
  const mapping = outputMappingFor(output.output_name)
  return {
    ...output,
    output_name: mapping.contextual_name || output.output_name,
    label: mapping.contextual_label || output.label,
    grain: draft.value.grain,
  }
}))
const adapterContextFields = computed<dataPlatform.RuleInputContract[]>(() => {
  const fields = new Map<string, dataPlatform.RuleInputContract>()
  for (const input of rule.value?.inputs ?? []) {
    const mapping = mappingFor(input.input_name)
    if (mapping.mapping_kind === 'Field' && mapping.source_field) {
      const source = selectedBinding.value?.fields.find((field) => field.field_name === mapping.source_field)
      if (!source) continue
      const current = fields.get(source.field_name)
      fields.set(source.field_name, {
        input_name: source.field_name,
        label: source.label || source.field_name,
        data_type: source.data_type,
        cardinality: source.cardinality,
        required: Boolean(current?.required || input.required),
        nullable: source.nullable,
        description: `Fabricated ${selectedBinding.value?.label || 'context'} value`,
      })
    }
    if (mapping.mapping_kind === 'Upstream Application' && mapping.upstream_application && mapping.upstream_output) {
      const upstream = context.value?.upstream_applications?.find((item) => item.name === mapping.upstream_application)
      const output = upstream?.outputs.find((item) => item.output_name === mapping.upstream_output)
      if (!output) continue
      const key = `${upstream?.application_code || upstream?.name}.${output.output_name}`
      fields.set(key, {
        input_name: key,
        label: `${upstream?.label || 'Upstream application'} · ${output.label || output.output_name}`,
        data_type: output.data_type,
        cardinality: output.cardinality,
        required: Boolean(input.required),
        nullable: output.nullable,
        description: 'Fabricated exact upstream output value',
      })
    }
  }
  return [...fields.values()]
})

onMounted(load)
watch(() => [props.decision, props.application], load)
watch(() => adapterContextFields.value.map((field) => field.input_name).join('|'), () => reconcileApplicationTests())

function newDraft(): dataPlatform.RuleApplicationDraft {
  return {
    name: null,
    modified: null,
    contract_revision: 2,
    application_code: '',
    label: '',
    version: 1,
    description: '',
    rule: '',
    pinned_rule_checksum: null,
    context_binding: null,
    context_binding_version: null,
    context_binding_checksum: null,
    grain: '',
    context_label: '',
    contextual_output_name: '',
    contextual_output_label: '',
    output_mappings: [],
    mappings: [],
    tests: [],
  }
}

function signature() {
  // Persistence metadata changes on every save, but adapter-test evidence is
  // tied to the versioned application content. Keep the comparison aligned
  // with checksum content so a no-op save does not make fresh evidence stale.
  return JSON.stringify({
    contract_revision: draft.value.contract_revision,
    application_code: draft.value.application_code,
    label: draft.value.label,
    version: draft.value.version,
    description: draft.value.description,
    rule: draft.value.rule,
    pinned_rule_checksum: draft.value.pinned_rule_checksum,
    context_binding: draft.value.context_binding,
    context_binding_version: draft.value.context_binding_version,
    context_binding_checksum: draft.value.context_binding_checksum,
    grain: draft.value.grain,
    context_label: draft.value.context_label,
    contextual_output_name: draft.value.contextual_output_name,
    contextual_output_label: draft.value.contextual_output_label,
    output_mappings: draft.value.output_mappings,
    mappings: draft.value.mappings,
    tests: draft.value.tests,
  })
}

function defaultMapping(inputName: string): dataPlatform.RuleApplicationMapping {
  return {
    input_name: inputName,
    mapping_kind: 'Field',
    source_binding: draft.value.context_binding,
    source_binding_checksum: draft.value.context_binding_checksum,
  }
}

function hydrateApp(value: dataPlatform.RuleApplicationDraft, detail: dataPlatform.RuleDetail) {
  const byInput = new Map((value.mappings ?? []).map((mapping) => [mapping.input_name, mapping]))
  const compatibilityOutputs = value.output_mappings?.length
    ? value.output_mappings
    : detail.outputs.length === 1
      ? [{
          rule_output: detail.outputs[0]!.output_name,
          contextual_name: value.contextual_output_name || detail.outputs[0]!.output_name,
          contextual_label: value.contextual_output_label || detail.outputs[0]!.label,
        }]
      : []
  const byOutput = new Map(compatibilityOutputs.map((mapping) => [mapping.rule_output, mapping]))
  const currentTests = draft.value.tests ?? []
  draft.value = {
    name: value.name,
    modified: value.modified,
    contract_revision: value.contract_revision ?? 2,
    application_code: value.application_code,
    label: value.label,
    version: value.version,
    description: value.description,
    rule: value.rule || detail.name,
    pinned_rule_checksum: value.pinned_rule_checksum,
    context_binding: value.context_binding,
    context_binding_version: value.context_binding_version,
    context_binding_checksum: value.context_binding_checksum,
    grain: value.grain || '',
    context_label: value.context_label || '',
    contextual_output_name: value.contextual_output_name || detail.outputs[0]?.output_name || '',
    contextual_output_label: value.contextual_output_label || detail.outputs[0]?.label || '',
    output_mappings: detail.outputs.map((output) => ({
      rule_output: output.output_name,
      contextual_name: byOutput.get(output.output_name)?.contextual_name || output.output_name,
      contextual_label: byOutput.get(output.output_name)?.contextual_label ?? output.label,
    })),
    mappings: detail.inputs.map((input) => ({
      ...defaultMapping(input.input_name),
      ...byInput.get(input.input_name),
      mapping_kind: displayMappingKind(byInput.get(input.input_name)?.mapping_kind || 'Field'),
    })),
    tests: (value.tests ?? currentTests).map((test) => ({
      ...test,
      context: { ...test.context },
      expected: { ...test.expected },
    })),
  }
  cleanSignature.value = signature()
}

async function load() {
  loading.value = true
  loadError.value = ''
  actionError.value = ''
  testError.value = ''
  errors.value = []
  testRun.value = null
  testedSignature.value = ''
  try {
    if (props.application) {
      const loaded = await dataPlatform.getApplication(props.application)
      if (loaded.contract_revision !== 2) throw new Error('Legacy or unsupported applications are read-only on their original path and cannot be reinterpreted as revision 2.')
      const [builderContext, detail] = await Promise.all([
        dataPlatform.getRuleBuilderContext(loaded.rule),
        dataPlatform.getRule(loaded.rule),
      ])
      application.value = loaded
      context.value = builderContext
      rule.value = detail
      hydrateApp(loaded, detail)
      if (loaded.test_summary) {
        testRun.value = {
          summary: loaded.test_summary,
          cases: loaded.test_results ?? [],
          engine: loaded.engine,
        }
        if (loaded.test_summary.total && loaded.test_summary.failed === 0) testedSignature.value = signature()
      }
    } else if (props.decision) {
      const [builderContext, detail] = await Promise.all([
        dataPlatform.getRuleBuilderContext(props.decision),
        dataPlatform.getRule(props.decision),
      ])
      if (detail.state !== 'Published' || detail.contract_revision !== 2 || !detail.checksum) {
        throw new Error('Only an exact Published revision 2 Rule checksum can start an application.')
      }
      context.value = builderContext
      rule.value = detail
      application.value = null
      hydrateApp({
        ...newDraft(),
        rule: detail.name,
        pinned_rule_checksum: detail.checksum,
        contextual_output_name: detail.outputs[0]?.output_name || '',
        contextual_output_label: detail.outputs[0]?.label || '',
        output_mappings: detail.outputs.map((output) => ({
          rule_output: output.output_name,
          contextual_name: output.output_name,
          contextual_label: output.label,
        })),
        mappings: detail.inputs.map((input) => defaultMapping(input.input_name)),
      }, detail)
    } else {
      throw new Error('A rule or application identifier is required.')
    }
  } catch (caught) {
    loadError.value = caught instanceof Error ? caught.message : 'The rule application could not be loaded.'
  } finally {
    loading.value = false
  }
}

function mappingFor(inputName: string) {
  return draft.value.mappings.find((mapping) => mapping.input_name === inputName) || defaultMapping(inputName)
}

function displayMappingKind(value: string) {
  const normalized = value.toLowerCase().replaceAll('_', ' ').trim()
  if (normalized === 'binding field' || normalized === 'bindingfield' || normalized === 'governed binding') return 'Field'
  if (normalized === 'rule output' || normalized === 'upstream rule output' || normalized === 'upstreamruleoutput') return 'Upstream Application'
  if (normalized === 'metadatareference' || normalized === 'metadata reference') return 'Metadata Reference'
  if (normalized === 'constant') return 'Constant'
  return value
}

function outputMappingFor(outputName: string): dataPlatform.RuleApplicationOutputMapping {
  return draft.value.output_mappings?.find((mapping) => mapping.rule_output === outputName) || {
    rule_output: outputName,
    contextual_name: outputName,
    contextual_label: rule.value?.outputs.find((output) => output.output_name === outputName)?.label || outputName,
  }
}

function updateOutputMapping(outputName: string, patch: Partial<dataPlatform.RuleApplicationOutputMapping>) {
  const current = outputMappingFor(outputName)
  const next = { ...current, ...patch, rule_output: outputName }
  const previousName = current.contextual_name
  const list = draft.value.output_mappings ?? []
  const index = list.findIndex((mapping) => mapping.rule_output === outputName)
  draft.value.output_mappings = index < 0
    ? [...list, next]
    : list.map((mapping, currentIndex) => currentIndex === index ? next : mapping)
  if (patch.contextual_name && patch.contextual_name !== previousName) {
    draft.value.tests = (draft.value.tests ?? []).map((test) => {
      if (!Object.prototype.hasOwnProperty.call(test.expected, previousName) || Object.prototype.hasOwnProperty.call(test.expected, patch.contextual_name!)) return test
      const expected = { ...test.expected, [patch.contextual_name!]: test.expected[previousName] }
      delete expected[previousName]
      return { ...test, expected }
    })
  }
  draft.value.contextual_output_name = detailCompatibilityOutputName()
  draft.value.contextual_output_label = detailCompatibilityOutputLabel()
}

function detailCompatibilityOutputName() {
  return rule.value?.outputs.length === 1 ? outputMappingFor(rule.value.outputs[0]!.output_name).contextual_name : ''
}

function detailCompatibilityOutputLabel() {
  return rule.value?.outputs.length === 1 ? outputMappingFor(rule.value.outputs[0]!.output_name).contextual_label || '' : ''
}

function updateMapping(inputName: string, patch: Partial<dataPlatform.RuleApplicationMapping>) {
  const current = mappingFor(inputName)
  const next = { ...current, ...patch, input_name: inputName }
  const index = draft.value.mappings.findIndex((mapping) => mapping.input_name === inputName)
  if (index < 0) draft.value.mappings = [...draft.value.mappings, next]
  else draft.value.mappings = draft.value.mappings.map((mapping, currentIndex) => currentIndex === index ? next : mapping)
}

function resetMappingKind(inputName: string, mappingKind: string) {
  updateMapping(inputName, {
    mapping_kind: mappingKind,
    source_binding: mappingKind === 'Field' ? draft.value.context_binding : null,
    source_binding_checksum: mappingKind === 'Field' ? draft.value.context_binding_checksum : null,
    source_field: null,
    constant_value: undefined,
    upstream_application: null,
    upstream_application_checksum: null,
    upstream_output: null,
    metadata_reference: null,
    metadata_revision: null,
    metadata_content_revision: null,
    metadata_checksum: null,
  })
}

function fieldOptions(input: dataPlatform.RuleInputContract) {
  return (selectedBinding.value?.fields ?? []).map((field) => ({
    value: field.field_name,
    label: `${field.label || field.field_name} · ${field.data_type}${field.cardinality === 'Many' ? '[]' : ''} · ${field.nullable ? 'nullable' : field.nullable === false ? 'non-null' : 'nullability unknown'}`,
    disabled: !compatible(input, field),
  }))
}

function metadataReferenceFor(name?: string | null) {
  return context.value?.metadata_references.find((item) => (
    item.name === name || item.code === name || item.reference_code === name
  ))
}

function metadataPins(reference?: dataPlatform.MetadataReference) {
  return {
    revision: reference?.metadata_revision ?? reference?.pinned_revision ?? null,
    contentRevision: reference?.metadata_content_revision ?? reference?.pinned_content_revision ?? null,
    checksum: reference?.metadata_checksum ?? null,
  }
}

function metadataCompatible(input: dataPlatform.RuleInputContract) {
  return compatible(input, {
    data_type: 'string',
    cardinality: 'One',
    nullable: false,
  })
}

function metadataOptions(input: dataPlatform.RuleInputContract) {
  return (context.value?.metadata_references ?? []).map((item) => ({
    value: item.name || item.code || item.reference_code || '',
    label: `${item.display_label || item.label || item.code || item.reference_code || item.name || 'Metadata reference'} · schema ${metadataPins(item).revision || '?'} · content ${metadataPins(item).contentRevision || '?'} · ${shortChecksum(metadataPins(item).checksum)}`,
    disabled: !metadataCompatible(input) || !metadataPins(item).revision || !metadataPins(item).contentRevision || !metadataPins(item).checksum,
  })).filter((item) => item.value)
}

function chooseMetadata(inputName: string, referenceName: string) {
  const selected = metadataReferenceFor(referenceName)
  const pins = metadataPins(selected)
  updateMapping(inputName, {
    metadata_reference: referenceName || null,
    metadata_revision: pins.revision,
    metadata_content_revision: pins.contentRevision,
    metadata_checksum: pins.checksum,
  })
}

function metadataError(inputName: string) {
  return errorMap.value[`mappings.${inputName}.metadata_reference`]
    || errorMap.value[`mappings.${inputName}.metadata_revision`]
    || errorMap.value[`mappings.${inputName}.metadata_content_revision`]
    || errorMap.value[`mappings.${inputName}.metadata_checksum`]
}

function upstreamOptions(input: dataPlatform.RuleInputContract) {
  return (context.value?.upstream_applications ?? []).map((item) => ({
    value: item.name,
    label: `${item.label} · v${item.version ?? '?'} · ${shortChecksum(item.checksum)}`,
    disabled: item.name === application.value?.name
      || item.state !== 'Published'
      || !item.checksum
      || item.grain !== draft.value.grain
      || !item.outputs.some((output) => compatible(input, output)),
  }))
}

function upstreamOutputOptions(input: dataPlatform.RuleInputContract, name?: string | null) {
  const upstream = context.value?.upstream_applications?.find((item) => item.name === name)
  return (upstream?.outputs ?? []).map((output) => ({
    value: output.output_name,
    label: `${output.label || output.output_name} · ${output.data_type}${output.cardinality === 'Many' ? '[]' : ''} · ${output.nullable ? 'nullable' : 'non-null'}`,
    disabled: !compatible(input, output),
  }))
}

function compatible(
  target: dataPlatform.RuleInputContract,
  source: { data_type: string; cardinality?: dataPlatform.RuleCardinality | null; nullable?: boolean | 0 | 1 },
) {
  if (target.data_type !== source.data_type || target.cardinality !== source.cardinality) return false
  if (!target.nullable && source.nullable !== false && source.nullable !== 0) return false
  return true
}

function chooseUpstream(inputName: string, upstreamName: string) {
  const selected = context.value?.upstream_applications?.find((item) => item.name === upstreamName)
  updateMapping(inputName, {
    upstream_application: upstreamName,
    upstream_application_checksum: selected?.checksum || null,
    upstream_output: null,
  })
}

function chooseContext(bindingName: string) {
  const binding = context.value?.bindings.find((item) => item.name === bindingName)
  draft.value.context_binding = bindingName || null
  draft.value.context_binding_version = binding?.version ?? null
  draft.value.context_binding_checksum = binding?.checksum ?? null
  draft.value.grain = binding?.grain || ''
  if (!draft.value.context_label) draft.value.context_label = binding?.label || ''
  draft.value.mappings = (rule.value?.inputs ?? []).map((input) => {
    const mapping = mappingFor(input.input_name)
    if (mapping.mapping_kind !== 'Field') return mapping
    const source = binding?.fields.find((field) => field.field_name === mapping.source_field)
    return {
      ...mapping,
      source_binding: binding?.name ?? null,
      source_binding_checksum: binding?.checksum ?? null,
      source_field: source && compatible(input, source) ? source.field_name : null,
    }
  })
  draft.value.tests = []
  testRun.value = null
  testedSignature.value = ''
}

async function chooseRuleVersion(name: string) {
  if (!name || name === draft.value.rule || readOnly.value) return
  switchingRule.value = true
  actionError.value = ''
  try {
    const selected = await dataPlatform.getRule(name)
    if (selected.state !== 'Published' || selected.contract_revision !== 2 || !selected.checksum) {
      throw new Error('The selected Rule version is not an exact Published revision 2 checksum.')
    }
    const previous = new Map(draft.value.mappings.map((mapping) => [mapping.input_name, mapping]))
    const previousOutputs = new Map((draft.value.output_mappings ?? []).map((mapping) => [mapping.rule_output, mapping]))
    rule.value = selected
    draft.value.rule = selected.name
    draft.value.pinned_rule_checksum = selected.checksum
    draft.value.contextual_output_name = selected.outputs[0]?.output_name || ''
    draft.value.contextual_output_label = selected.outputs[0]?.label || ''
    draft.value.output_mappings = selected.outputs.map((output) => previousOutputs.get(output.output_name) || {
      rule_output: output.output_name,
      contextual_name: output.output_name,
      contextual_label: output.label,
    })
    if (selected.outputs.length !== 1) {
      draft.value.contextual_output_name = ''
      draft.value.contextual_output_label = ''
    }
    draft.value.mappings = selected.inputs.map((input) => ({
      ...defaultMapping(input.input_name),
      ...previous.get(input.input_name),
      input_name: input.input_name,
    }))
    for (const input of selected.inputs) {
      const mapping = mappingFor(input.input_name)
      if (mapping.mapping_kind === 'Field') {
        const field = selectedBinding.value?.fields.find((item) => item.field_name === mapping.source_field)
        if (!field || !compatible(input, field)) updateMapping(input.input_name, { source_field: null })
      }
    }
    draft.value.tests = []
    testRun.value = null
    testedSignature.value = ''
    success.value = `Rule v${selected.version} selected for this draft only. Resolve mappings and rerun adapter examples before publishing.`
  } catch (caught) {
    actionError.value = caught instanceof Error ? caught.message : 'The selected Rule version could not be loaded.'
  } finally {
    switchingRule.value = false
  }
}

function constantText(value: unknown) {
  if (value === null || value === undefined) return ''
  return typeof value === 'object' ? JSON.stringify(value) : String(value)
}

function parseConstant(raw: string, input: dataPlatform.RuleInputContract): unknown {
  const value = input.data_type === 'string' ? raw : raw.trim()
  if (input.cardinality === 'Many') {
    try { return JSON.parse(value) } catch { return value }
  }
  if (input.data_type === 'number') return Number.isFinite(Number(value)) ? Number(value) : value
  if (input.data_type === 'boolean') return value === 'true'
  return value
}

function validIsoDate(value: string) {
  const match = value.match(/^(\d{4})-(\d{2})-(\d{2})$/)
  if (!match) return false
  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  const parsed = new Date(Date.UTC(year, month - 1, day))
  return parsed.getUTCFullYear() === year && parsed.getUTCMonth() === month - 1 && parsed.getUTCDate() === day
}

function validIsoDateTime(value: string) {
  const match = value.match(/^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.\d{1,6})?)?(Z|[+-](\d{2}):(\d{2}))?$/)
  if (!match || !validIsoDate(match[1]!)) return false
  const hour = Number(match[2])
  const minute = Number(match[3])
  const second = Number(match[4] ?? 0)
  const offsetHour = Number(match[6] ?? 0)
  const offsetMinute = Number(match[7] ?? 0)
  return hour <= 23 && minute <= 59 && second <= 59 && offsetHour <= 23 && offsetMinute <= 59
}

function constantCompatibilityError(input: dataPlatform.RuleInputContract, value: unknown) {
  if (value === undefined) return `Choose a typed constant state for ${input.label}.`
  if (input.cardinality === 'Many' && !Array.isArray(value)) return `${input.label} requires a JSON array because its cardinality is Many.`
  if (input.cardinality === 'One' && Array.isArray(value)) return `${input.label} requires one scalar value, not an array.`

  const values = input.cardinality === 'Many' ? value as unknown[] : [value]
  for (const item of values) {
    if (item === null) {
      if (!input.nullable) return `${input.label} is non-nullable.`
      continue
    }
    const valid = input.data_type === 'string'
      ? typeof item === 'string'
      : input.data_type === 'number'
        ? typeof item === 'number' && Number.isFinite(item)
        : input.data_type === 'boolean'
          ? typeof item === 'boolean'
          : input.data_type === 'date'
            ? typeof item === 'string' && validIsoDate(item)
            : input.data_type === 'date and time'
              ? typeof item === 'string' && validIsoDateTime(item)
              : false
    if (!valid) return `${input.label} must be ${input.cardinality} ${input.data_type}; implicit conversion is not allowed.`
  }
  return null
}

function defaultConstant(input: dataPlatform.RuleInputContract): unknown {
  if (input.cardinality === 'Many') return []
  if (input.data_type === 'number') return 0
  if (input.data_type === 'boolean') return false
  if (input.data_type === 'date') return '2026-01-01'
  if (input.data_type === 'date and time') return '2026-01-01T00:00:00Z'
  return 'example'
}

function constantMode(mapping: dataPlatform.RuleApplicationMapping) {
  if (mapping.constant_value === undefined) return ''
  if (mapping.constant_value === null) return 'null'
  if (mapping.constant_value === '') return 'empty'
  return 'value'
}

function constantModeOptions(input: dataPlatform.RuleInputContract) {
  const options = [{ value: 'value', label: 'Concrete value' }]
  if (input.data_type === 'string' && input.cardinality !== 'Many') options.push({ value: 'empty', label: 'Empty string' })
  if (input.nullable) options.push({ value: 'null', label: 'Explicit null' })
  return options
}

function setConstantMode(input: dataPlatform.RuleInputContract, mode: string) {
  updateMapping(input.input_name, {
    constant_value: mode === 'null' ? null : mode === 'empty' ? '' : defaultConstant(input),
  })
}

function validate(includeTests = false): AppError[] {
  const found: AppError[] = []
  const add = (path: string, message: string, target: string) => found.push({ path, message, target })
  if (!draft.value.application_code.trim()) add('application_code', 'Enter a stable application code.', 'application-code')
  else if (!/^[A-Z][A-Z0-9_-]*$/.test(draft.value.application_code.trim())) add('application_code', 'Use uppercase A-Z, numbers, underscores, or hyphens, starting with A-Z.', 'application-code')
  if (!draft.value.label.trim()) add('label', 'Enter an application label.', 'application-label')
  if (!draft.value.context_label.trim()) add('context_label', 'Name the business context where this Rule is applied.', 'application-context-label')
  if (!draft.value.context_binding) add('context_binding', 'Choose one exact Published context binding.', 'application-context-binding')
  if (draft.value.context_binding_version == null) add('context_binding_version', 'The context has no exact version and cannot be pinned.', 'application-context-binding')
  if (!draft.value.context_binding_checksum) add('context_binding_checksum', 'The context has no Published checksum and cannot be pinned.', 'application-context-binding')
  else if (!contextPinResolves.value) add('context_binding_checksum', 'The stored context checksum does not resolve to the selected exact binding version.', 'application-context-binding')
  if (!draft.value.grain.trim()) add('grain', 'The selected context must declare its evaluation grain.', 'application-grain')
  else if (rule.value?.grain && draft.value.grain !== rule.value.grain) add('grain', `Context grain ${draft.value.grain} is incompatible with Rule grain ${rule.value.grain}; no implicit conversion is allowed.`, 'application-grain')
  if (!draft.value.rule) add('rule', 'Select an exact Published Rule version.', 'application-rule-version')
  if (!draft.value.pinned_rule_checksum) add('pinned_rule_checksum', 'The selected Rule has no Published checksum and cannot be pinned.', 'application-rule-pin')
  else if (!pinResolves.value) add('pinned_rule_checksum', 'The stored Rule checksum does not match the selected exact version.', 'application-rule-pin')
  const expectedOutputs = new Set((rule.value?.outputs ?? []).map((output) => output.output_name))
  const seenRuleOutputs = new Set<string>()
  const seenContextualOutputs = new Set<string>()
  for (const mapping of draft.value.output_mappings ?? []) {
    const target = `output-mapping-${mapping.rule_output}`
    if (!expectedOutputs.has(mapping.rule_output)) add('output_mappings', `Remove the extra output mapping for ${mapping.rule_output}.`, 'application-outputs-heading')
    if (seenRuleOutputs.has(mapping.rule_output)) add(`output_mappings.${mapping.rule_output}.contextual_name`, `${mapping.rule_output} is exposed more than once.`, target)
    seenRuleOutputs.add(mapping.rule_output)
    if (!mapping.contextual_name.trim()) add(`output_mappings.${mapping.rule_output}.contextual_name`, `Name the contextual output for ${mapping.rule_output}.`, target)
    else if (!/^[A-Za-z][A-Za-z0-9_]*$/.test(mapping.contextual_name.trim())) add(`output_mappings.${mapping.rule_output}.contextual_name`, `${mapping.contextual_name} is not a valid contextual output name.`, target)
    else if (seenContextualOutputs.has(mapping.contextual_name)) add(`output_mappings.${mapping.rule_output}.contextual_name`, `${mapping.contextual_name} is duplicated.`, target)
    seenContextualOutputs.add(mapping.contextual_name)
  }
  for (const output of rule.value?.outputs ?? []) {
    if (!seenRuleOutputs.has(output.output_name)) add(`output_mappings.${output.output_name}.contextual_name`, `Expose Rule output ${output.label || output.output_name} exactly once.`, `output-mapping-${output.output_name}`)
  }

  const expectedInputs = new Set((rule.value?.inputs ?? []).map((input) => input.input_name))
  const seenInputs = new Set<string>()
  for (const mapping of draft.value.mappings) {
    if (!expectedInputs.has(mapping.input_name)) add('mappings', `Remove the extra mapping for ${mapping.input_name}.`, 'application-mappings-heading')
    if (seenInputs.has(mapping.input_name)) add('mappings', `${mapping.input_name} is mapped more than once.`, 'application-mappings-heading')
    seenInputs.add(mapping.input_name)
  }

  for (const input of rule.value?.inputs ?? []) {
    const mapping = mappingFor(input.input_name)
    const prefix = `mappings.${input.input_name}`
    if (!['Field', 'Constant', 'Metadata Reference', 'Upstream Application'].includes(mapping.mapping_kind)) {
      add(`${prefix}.mapping_kind`, `Choose one supported mapping kind for ${input.label}.`, `mapping-${input.input_name}-kind`)
    } else if (mapping.mapping_kind === 'Field') {
      if (!mapping.source_field) add(`${prefix}.source_field`, `Choose a compatible context field for ${input.label}.`, `mapping-${input.input_name}-field`)
      const source = selectedBinding.value?.fields.find((field) => field.field_name === mapping.source_field)
      if (mapping.source_field && (!source || !compatible(input, source))) add(`${prefix}.source_field`, `${mapping.source_field} is not assignment-compatible with ${input.label}, including nullability.`, `mapping-${input.input_name}-field`)
      if (mapping.source_binding !== draft.value.context_binding || mapping.source_binding_checksum !== draft.value.context_binding_checksum) add(`${prefix}.source_binding_checksum`, `The field mapping for ${input.label} is not pinned to the selected context checksum.`, `mapping-${input.input_name}-field`)
    } else if (mapping.mapping_kind === 'Constant') {
      const incompatibility = constantCompatibilityError(input, mapping.constant_value)
      if (incompatibility) add(`${prefix}.constant_value`, incompatibility, `mapping-${input.input_name}-constant-mode`)
    } else if (mapping.mapping_kind === 'Metadata Reference') {
      const reference = metadataReferenceFor(mapping.metadata_reference)
      const pins = metadataPins(reference)
      if (!metadataCompatible(input)) add(`${prefix}.metadata_reference`, `Metadata references provide one non-null string and cannot satisfy ${input.data_type}${input.cardinality === 'Many' ? '[]' : ''}.`, `mapping-${input.input_name}-metadata`)
      else if (!mapping.metadata_reference) add(`${prefix}.metadata_reference`, `Choose an exact governed metadata reference for ${input.label}.`, `mapping-${input.input_name}-metadata`)
      else if (!reference) add(`${prefix}.metadata_reference`, `The governed metadata reference for ${input.label} is no longer available.`, `mapping-${input.input_name}-metadata`)
      else if (!pins.revision) add(`${prefix}.metadata_revision`, `The metadata reference for ${input.label} has no exact schema revision.`, `mapping-${input.input_name}-metadata`)
      else if (!pins.contentRevision) add(`${prefix}.metadata_content_revision`, `The metadata reference for ${input.label} has no exact content revision.`, `mapping-${input.input_name}-metadata`)
      else if (!pins.checksum) add(`${prefix}.metadata_checksum`, `The metadata reference for ${input.label} has no canonical checksum.`, `mapping-${input.input_name}-metadata`)
      else if (mapping.metadata_revision !== pins.revision || mapping.metadata_content_revision !== pins.contentRevision || mapping.metadata_checksum !== pins.checksum) add(`${prefix}.metadata_checksum`, `The stored metadata pin for ${input.label} does not match its exact governed revision and checksum.`, `mapping-${input.input_name}-metadata`)
    } else if (mapping.mapping_kind === 'Upstream Application') {
      const upstream = context.value?.upstream_applications?.find((item) => item.name === mapping.upstream_application)
      const output = upstream?.outputs.find((item) => item.output_name === mapping.upstream_output)
      if (!mapping.upstream_application) add(`${prefix}.upstream_application`, `Choose an exact upstream application for ${input.label}.`, `mapping-${input.input_name}-upstream`)
      else if (mapping.upstream_application === application.value?.name) add(`${prefix}.upstream_application`, 'An application cannot depend on itself.', `mapping-${input.input_name}-upstream`)
      else if (upstream?.state !== 'Published' || !mapping.upstream_application_checksum || mapping.upstream_application_checksum !== upstream.checksum) add(`${prefix}.upstream_application_checksum`, `The upstream application for ${input.label} must resolve to one exact Published checksum.`, `mapping-${input.input_name}-upstream`)
      else if (upstream.grain !== draft.value.grain) add(`${prefix}.upstream_application`, `Upstream grain ${upstream.grain || 'unknown'} is incompatible with ${draft.value.grain}; no conversion is inferred.`, `mapping-${input.input_name}-upstream`)
      if (!mapping.upstream_output) add(`${prefix}.upstream_output`, `Choose a named upstream output for ${input.label}.`, `mapping-${input.input_name}-upstream-output`)
      else if (!output || !compatible(input, output)) add(`${prefix}.upstream_output`, `The upstream output is not type, cardinality, or nullability compatible with ${input.label}.`, `mapping-${input.input_name}-upstream-output`)
    }
  }

  if (includeTests) {
    const tests = draft.value.tests ?? []
    if (!tests.length) add('tests', 'Add at least one adapter example.', 'application-test-editor-heading')
    const names = new Set<string>()
    tests.forEach((test, index) => {
      const name = test.case_name.trim()
      if (!name) add(`tests.${index}.case_name`, `Adapter example ${index + 1} needs a name.`, `test-${index}-name`)
      else if (names.has(name)) add(`tests.${index}.case_name`, `${name} is duplicated.`, `test-${index}-name`)
      names.add(name)
      for (const field of adapterContextFields.value) {
        const present = Object.prototype.hasOwnProperty.call(test.context, field.input_name)
        if (field.required && !present) add(`tests.${index}.context.${field.input_name}`, `${name || `Example ${index + 1}`} must include ${field.label}.`, `test-${index}-input-${field.input_name}-mode`)
        else if (present && test.context[field.input_name] === null && !field.nullable) add(`tests.${index}.context.${field.input_name}`, `${field.label} is non-nullable in this context.`, `test-${index}-input-${field.input_name}-mode`)
        else if (present && test.context[field.input_name] === '' && field.data_type !== 'string') add(`tests.${index}.context.${field.input_name}`, `${field.label} cannot use an empty string for type ${field.data_type}.`, `test-${index}-input-${field.input_name}-mode`)
      }
      for (const output of contextualOutputs.value) {
        const present = Object.prototype.hasOwnProperty.call(test.expected, output.output_name)
        if (!present) add(`tests.${index}.expected.${output.output_name}`, `${name || `Example ${index + 1}`} needs an expected output.`, `test-${index}-output-${output.output_name}-mode`)
        else if (test.expected[output.output_name] === null && !output.nullable) add(`tests.${index}.expected.${output.output_name}`, `${output.label} is non-nullable.`, `test-${index}-output-${output.output_name}-mode`)
        else if (test.expected[output.output_name] === '' && output.data_type !== 'string') add(`tests.${index}.expected.${output.output_name}`, `${output.label} cannot use an empty string for type ${output.data_type}.`, `test-${index}-output-${output.output_name}-mode`)
      }
    })
  }
  return found
}

function reconcileApplicationTests() {
  const contextNames = new Set(adapterContextFields.value.map((field) => field.input_name))
  const outputNames = new Set(contextualOutputs.value.map((output) => output.output_name))
  let removed = 0
  draft.value.tests = (draft.value.tests ?? []).map((test) => {
    const contextValues = Object.fromEntries(Object.entries(test.context).filter(([name]) => {
      const keep = contextNames.has(name)
      if (!keep) removed += 1
      return keep
    }))
    const expected = Object.fromEntries(Object.entries(test.expected).filter(([name]) => {
      const keep = outputNames.has(name)
      if (!keep) removed += 1
      return keep
    }))
    return { ...test, context: contextValues, expected }
  })
  if (removed) reconciliationNotice.value = `${removed} stale adapter-example ${removed === 1 ? 'value was' : 'values were'} removed after the mapping contract changed.`
}

async function showErrors(found: AppError[]) {
  errors.value = found
  if (!found.length) return false
  await nextTick()
  errorSummary.value?.focus()
  return true
}

async function goToError(error: AppError) {
  await nextTick()
  document.getElementById(error.target)?.focus()
}

async function save() {
  if (await showErrors(validate(false))) return null
  saving.value = true
  actionError.value = ''
  success.value = ''
  try {
    const submittedSignature = signature()
    const saved = await dataPlatform.saveApplicationDraft(draft.value)
    application.value = saved
    hydrateApp({ ...saved, tests: saved.tests ?? draft.value.tests }, rule.value!)
    if (testedSignature.value !== submittedSignature || signature() !== submittedSignature) {
      testedSignature.value = ''
      testRun.value = null
    }
    success.value = 'Application draft saved with exact Rule and context checksum pins.'
    if (!props.application && saved.name) await router.replace({ name: 'data-platform.rule.application', params: { application: saved.name } })
    return saved
  } catch (caught) {
    actionError.value = caught instanceof Error ? caught.message : 'The application draft could not be saved.'
    appendServerErrors(caught)
    return null
  } finally {
    saving.value = false
  }
}

async function runTests() {
  if (await showErrors(validate(true))) return
  if (!canRunTests.value) {
    testError.value = 'Save the draft first; the backend must explicitly grant adapter-test capability for this application.'
    return
  }
  testing.value = true
  testError.value = ''
  testRun.value = null
  try {
    testRun.value = await dataPlatform.runApplicationTests({
      application: draft.value.name || undefined,
      draft: draft.value,
      tests: draft.value.tests,
    })
    testedSignature.value = signature()
  } catch (caught) {
    testError.value = caught instanceof Error ? caught.message : 'The backend adapter examples could not run.'
  } finally {
    testing.value = false
  }
}

async function publish() {
  if (!canPublish.value) return
  if (await showErrors(validate(true))) return
  publishing.value = true
  actionError.value = ''
  try {
    const saved = isDirty.value ? await save() : application.value
    if (!saved?.name) return
    await dataPlatform.publishDefinition('Ledger Rule Application', saved.name)
    success.value = 'Application version published. Other applications and data products remain on their exact pins.'
    await load()
  } catch (caught) {
    actionError.value = caught instanceof Error ? caught.message : 'The backend rejected application publication.'
    appendServerErrors(caught)
  } finally {
    publishing.value = false
  }
}

async function createVersion() {
  if (!application.value?.name) return
  versioning.value = true
  actionError.value = ''
  try {
    const next = await dataPlatform.createNextVersion('Ledger Rule Application', application.value.name)
    await router.push({ name: 'data-platform.rule.application', params: { application: next.name } })
  } catch (caught) {
    actionError.value = caught instanceof Error ? caught.message : 'A new application draft version could not be created.'
  } finally {
    versioning.value = false
  }
}

function appendServerErrors(caught: unknown) {
  if (!(caught instanceof CommandError) || !caught.fieldErrors.length) return
  void showErrors(caught.fieldErrors.map((error) => ({
    path: error.path,
    message: error.message,
    target: targetForPath(error.path),
  })))
}

function targetForPath(path: string) {
  if (path === 'tests') return 'application-test-editor-heading'
  if (path === 'mappings') return 'application-mappings-heading'
  if (path === 'output_mappings') return 'application-outputs-heading'
  const outputMapping = path.match(/^output_mappings\.([^.]+)\.(contextual_name|contextual_label)$/)
  if (outputMapping) return `output-mapping-${outputMapping[1]}${outputMapping[2] === 'contextual_label' ? '-label' : ''}`
  const mapping = path.match(/^mappings\.([^.]+)\.([^.]+)$/)
  if (mapping) {
    const suffix = mapping[2] === 'source_field' || mapping[2] === 'source_binding_checksum'
      ? 'field'
      : mapping[2] === 'constant_value' ? 'constant-mode'
        : mapping[2].startsWith('metadata_') ? 'metadata'
          : mapping[2] === 'upstream_output' ? 'upstream-output'
            : mapping[2].startsWith('upstream_') ? 'upstream' : 'kind'
    return `mapping-${mapping[1]}-${suffix}`
  }
  const test = path.match(/^tests\.(\d+)\.(context|expected)\.(.+)$/)
  if (test) return `test-${test[1]}-${test[2] === 'context' ? 'input' : 'output'}-${test[3]}-mode`
  const testName = path.match(/^tests\.(\d+)\.case_name$/)
  if (testName) return `test-${testName[1]}-name`
  const simple: Record<string, string> = {
    application_code: 'application-code',
    label: 'application-label',
    context_label: 'application-context-label',
    context_binding: 'application-context-binding',
    context_binding_version: 'application-context-binding',
    context_binding_checksum: 'application-context-binding',
    grain: 'application-grain',
    rule: 'application-rule-version',
    pinned_rule_checksum: 'application-rule-pin',
    contextual_output_name: 'application-output-name',
    contextual_output_label: 'application-output-label',
  }
  return simple[path] || 'application-builder-heading'
}

function shortChecksum(value?: string | null) {
  return value ? value.slice(0, 13) : 'no checksum'
}
</script>

<template>
  <section class="rule-page" aria-labelledby="application-builder-heading">
    <DataPlatformNav />
    <header class="rule-page__header">
      <div class="rule-page__header-copy">
        <p class="eyebrow">Context-specific adapter</p>
        <h1 id="application-builder-heading">{{ application ? application.label : 'Apply a published Rule' }}</h1>
        <p>Pin one reusable Rule to one exact governed context, map every input, expose every output, and compose exact upstream dependencies as an acyclic graph.</p>
      </div>
      <div class="rule-page__actions">
        <Chip mono>Application v{{ draft.version }}</Chip>
        <Chip :tone="application?.state === 'Published' ? 'published' : application?.state === 'Retired' ? 'neutral' : 'draft'">{{ application?.state || 'Draft' }}</Chip>
        <Chip v-if="!readOnly" :tone="!application?.name || isDirty ? 'warn' : 'neutral'">{{ !application?.name ? 'New draft · not saved' : isDirty ? 'Unsaved changes' : 'Draft saved' }}</Chip>
      </div>
    </header>

    <div v-if="loading" class="dp-state" role="status"><span class="dp-state__spinner" aria-hidden="true" /><p>Loading exact application contracts…</p></div>
    <div v-else-if="loadError" class="dp-state dp-state--error" role="alert"><p>{{ loadError }}</p><Btn size="sm" @click="load">Try again</Btn></div>

    <template v-else-if="rule">
      <div v-if="errors.length" ref="errorSummary" class="rule-error-summary" role="alert" tabindex="-1" aria-labelledby="application-errors-heading">
        <h2 id="application-errors-heading">Fix {{ errors.length }} {{ errors.length === 1 ? 'item' : 'items' }}</h2>
        <ul><li v-for="item in errors" :key="`${item.path}-${item.message}`"><a :href="`#${item.target}`" @click.prevent="goToError(item)">{{ item.message }}</a></li></ul>
      </div>

      <div v-if="capabilityReasons.length" class="rule-status rule-status--error" role="alert"><strong>Backend capability boundary</strong><span v-for="reason in capabilityReasons" :key="reason">{{ reason }}</span></div>

      <Panel title="Exact Rule pin" note="The application references one immutable Published version. A newer Rule never moves this consumer automatically.">
        <div class="rule-pin">
          <div class="rule-field">
            <label for="application-rule-version">Rule version</label>
            <ChoiceSelect
              v-if="!readOnly"
              id="application-rule-version"
              :model-value="draft.rule"
              :options="ruleVersionOptions"
              :allow-empty="false"
              :disabled="switchingRule || !canEditApplication"
              :invalid="Boolean(errorMap.rule || errorMap.pinned_rule_checksum)"
              :described-by="errorMap.rule || errorMap.pinned_rule_checksum ? 'application-rule-pin-error' : undefined"
              @update:model-value="chooseRuleVersion"
            />
            <strong v-else>{{ rule.label }} · v{{ rule.version }}</strong>
            <span class="mono">{{ rule.code }}</span>
          </div>
          <div id="application-rule-pin" tabindex="-1"><p class="eyebrow">Pinned checksum</p><strong class="mono">{{ exactPin || 'Missing checksum' }}</strong><span v-if="errorMap.rule || errorMap.pinned_rule_checksum" id="application-rule-pin-error" class="rule-field__error">{{ errorMap.rule || errorMap.pinned_rule_checksum }}</span></div>
          <Chip :tone="!exactPin || !pinResolves ? 'block' : upgradeAvailable ? 'warn' : 'published'">{{ !exactPin ? 'Missing pin' : !pinResolves ? 'Pin mismatch' : upgradeAvailable ? 'Upgrade available' : 'Exact pin current' }}</Chip>
        </div>
        <div v-if="upgradeAvailable" class="rule-upgrade-warning"><strong>This version remains pinned.</strong><p>Create its next Draft, select a newer Published Rule version, resolve mappings, and rerun adapter examples. No other consumer moves.</p><span v-if="availableRuleVersion" class="mono">Available v{{ availableRuleVersion.version }} · {{ availableRuleVersion.checksum }}</span><span v-else>Newer-version evidence was reported, but its checksum is not present in the current catalog response.</span></div>
        <div v-else-if="exactPin && !pinResolves" class="rule-status rule-status--error" role="alert"><strong>Checksum mismatch</strong><span>The stored pin does not resolve to the fetched exact Rule version. Save and publication are blocked.</span></div>
      </Panel>

      <p v-if="readOnly" class="rule-runtime"><span class="rule-runtime__mark" aria-hidden="true">L</span><span><strong>Immutable {{ application?.state?.toLowerCase() }} version</strong><br />Create the next application version before changing the context, mappings, output, or examples.</span></p>

      <fieldset class="rule-readonly-scope" :disabled="readOnly || !canEditApplication">
        <Panel title="Application identity" note="The adapter has its own stable identity and version; its contextual target is pinned separately.">
          <div class="rule-form-grid">
            <div class="rule-field"><label for="application-code">Application code</label><input id="application-code" v-model.trim="draft.application_code" class="rule-input mono" :readonly="Boolean(draft.name)" :aria-invalid="Boolean(errorMap.application_code) || undefined" :aria-describedby="errorMap.application_code ? 'application-code-help application-code-error' : 'application-code-help'" placeholder="RIVERBEND_ACCOUNT_REQUIRED_IDENTIFIER" /><span id="application-code-help" class="rule-field__hint">Use uppercase A-Z, numbers, underscores, or hyphens.</span><span v-if="errorMap.application_code" id="application-code-error" class="rule-field__error">{{ errorMap.application_code }}</span></div>
            <div class="rule-field"><label for="application-label">Label</label><input id="application-label" v-model.trim="draft.label" class="rule-input" :aria-invalid="Boolean(errorMap.label) || undefined" :aria-describedby="errorMap.label ? 'application-label-error' : undefined" placeholder="Account required identifier" /><span v-if="errorMap.label" id="application-label-error" class="rule-field__error">{{ errorMap.label }}</span></div>
            <div class="rule-field rule-field--wide"><label for="application-description">Description</label><textarea id="application-description" v-model.trim="draft.description" class="rule-textarea" placeholder="Why and where is this Rule applied?" /></div>
          </div>
        </Panel>

        <Panel title="Exact context pin" note="All Field mappings come from this one Published Source Binding; per-input context mixing is not allowed in revision 2.">
          <div class="rule-form-grid">
            <div class="rule-field">
              <label for="application-context-binding">Published context binding</label>
              <ChoiceSelect id="application-context-binding" :model-value="draft.context_binding || ''" :options="bindingOptions" placeholder="Choose one exact context" :invalid="Boolean(errorMap.context_binding || errorMap.context_binding_version || errorMap.context_binding_checksum)" :described-by="errorMap.context_binding || errorMap.context_binding_version || errorMap.context_binding_checksum ? 'application-context-binding-error' : 'application-context-binding-help'" @update:model-value="chooseContext" />
              <span id="application-context-binding-help" class="rule-field__hint">Only backend-declared Published bindings with checksums are selectable.</span>
              <span v-if="errorMap.context_binding || errorMap.context_binding_version || errorMap.context_binding_checksum" id="application-context-binding-error" class="rule-field__error">{{ errorMap.context_binding || errorMap.context_binding_version || errorMap.context_binding_checksum }}</span>
            </div>
            <div class="rule-field"><label for="application-context-label">Context label</label><input id="application-context-label" v-model.trim="draft.context_label" class="rule-input" :aria-invalid="Boolean(errorMap.context_label) || undefined" :aria-describedby="errorMap.context_label ? 'application-context-label-error' : undefined" placeholder="Riverbend Account Master" /><span v-if="errorMap.context_label" id="application-context-label-error" class="rule-field__error">{{ errorMap.context_label }}</span></div>
            <div class="rule-field"><label for="application-grain">Inherited grain</label><input id="application-grain" class="rule-input mono" :value="draft.grain" readonly aria-readonly="true" :aria-invalid="Boolean(errorMap.grain) || undefined" :aria-describedby="errorMap.grain ? 'application-grain-error' : undefined" /><span v-if="errorMap.grain" id="application-grain-error" class="rule-field__error">{{ errorMap.grain }}</span></div>
            <div class="rule-field"><span class="rule-field__label">Context checksum</span><strong class="rule-pin-value mono">{{ draft.context_binding_checksum || 'No exact checksum selected' }}</strong><Chip :tone="contextPinResolves ? 'published' : 'block'">{{ contextPinResolves ? 'Exact context pin' : 'Context pin unresolved' }}</Chip></div>
          </div>
        </Panel>

        <Panel title="Input mappings" note="Map from a compatible binding field, typed constant, exact governed metadata reference, or exact upstream application output.">
          <h3 id="application-mappings-heading" class="sr-only" tabindex="-1">Complete input mapping contract</h3>
          <div class="rule-mapping-list">
            <article v-for="input in rule.inputs" :key="input.input_name" class="rule-mapping-card">
              <header><div><p class="eyebrow">Rule input</p><h3>{{ input.label }}</h3><span class="mono">{{ input.input_name }} · {{ input.data_type }}{{ input.cardinality === 'Many' ? '[]' : '' }} · {{ input.required ? 'required' : 'optional' }} · {{ input.nullable ? 'nullable' : 'non-null' }}</span></div><Chip tone="kind">{{ input.cardinality || 'Unspecified' }}</Chip></header>
              <div class="rule-mapping-grid">
                <div class="rule-field"><label :for="`mapping-${input.input_name}-kind`">Mapping kind</label><ChoiceSelect :id="`mapping-${input.input_name}-kind`" :model-value="mappingFor(input.input_name).mapping_kind" :options="mappingKindOptions" :allow-empty="false" :invalid="Boolean(errorMap[`mappings.${input.input_name}.mapping_kind`])" :described-by="errorMap[`mappings.${input.input_name}.mapping_kind`] ? `mapping-${input.input_name}-kind-error` : undefined" @update:model-value="resetMappingKind(input.input_name, $event)" /><span v-if="errorMap[`mappings.${input.input_name}.mapping_kind`]" :id="`mapping-${input.input_name}-kind-error`" class="rule-field__error">{{ errorMap[`mappings.${input.input_name}.mapping_kind`] }}</span></div>
                <div v-if="mappingFor(input.input_name).mapping_kind === 'Field'" class="rule-field">
                  <label :for="`mapping-${input.input_name}-field`">Compatible context field</label>
                  <ChoiceSelect :id="`mapping-${input.input_name}-field`" :model-value="mappingFor(input.input_name).source_field || ''" :options="fieldOptions(input)" placeholder="Choose a compatible field" :disabled="!contextPinResolves" :invalid="Boolean(errorMap[`mappings.${input.input_name}.source_field`] || errorMap[`mappings.${input.input_name}.source_binding_checksum`])" :described-by="errorMap[`mappings.${input.input_name}.source_field`] || errorMap[`mappings.${input.input_name}.source_binding_checksum`] ? `mapping-${input.input_name}-field-error` : undefined" @update:model-value="updateMapping(input.input_name, { source_binding: draft.context_binding, source_binding_checksum: draft.context_binding_checksum, source_field: $event })" />
                  <span v-if="errorMap[`mappings.${input.input_name}.source_field`] || errorMap[`mappings.${input.input_name}.source_binding_checksum`]" :id="`mapping-${input.input_name}-field-error`" class="rule-field__error">{{ errorMap[`mappings.${input.input_name}.source_field`] || errorMap[`mappings.${input.input_name}.source_binding_checksum`] }}</span>
                </div>
                <template v-else-if="mappingFor(input.input_name).mapping_kind === 'Constant'">
                  <div class="rule-field"><label :for="`mapping-${input.input_name}-constant-mode`">Constant state</label><ChoiceSelect :id="`mapping-${input.input_name}-constant-mode`" :model-value="constantMode(mappingFor(input.input_name))" :options="constantModeOptions(input)" placeholder="Choose value state" :invalid="Boolean(errorMap[`mappings.${input.input_name}.constant_value`])" :described-by="errorMap[`mappings.${input.input_name}.constant_value`] ? `mapping-${input.input_name}-constant-error` : undefined" @update:model-value="setConstantMode(input, $event)" /></div>
                  <div v-if="constantMode(mappingFor(input.input_name)) === 'value'" class="rule-field"><label :for="`mapping-${input.input_name}-constant`">Typed value</label><ChoiceSelect v-if="input.data_type === 'boolean' && input.cardinality !== 'Many'" :id="`mapping-${input.input_name}-constant`" :model-value="constantText(mappingFor(input.input_name).constant_value)" :options="[{ value: 'true', label: 'True' }, { value: 'false', label: 'False' }]" :allow-empty="false" @update:model-value="updateMapping(input.input_name, { constant_value: parseConstant($event, input) })" /><textarea v-else-if="input.cardinality === 'Many'" :id="`mapping-${input.input_name}-constant`" class="rule-textarea rule-textarea--compact mono" :value="constantText(mappingFor(input.input_name).constant_value)" placeholder="[]" @input="updateMapping(input.input_name, { constant_value: parseConstant(($event.target as HTMLTextAreaElement).value, input) })" /><input v-else :id="`mapping-${input.input_name}-constant`" class="rule-input" :value="constantText(mappingFor(input.input_name).constant_value)" :type="input.data_type === 'date' ? 'date' : 'text'" :inputmode="input.data_type === 'number' ? 'decimal' : undefined" @input="updateMapping(input.input_name, { constant_value: parseConstant(($event.target as HTMLInputElement).value, input) })" /></div>
                  <span v-if="errorMap[`mappings.${input.input_name}.constant_value`]" :id="`mapping-${input.input_name}-constant-error`" class="rule-field__error">{{ errorMap[`mappings.${input.input_name}.constant_value`] }}</span>
                </template>
                <div v-else-if="mappingFor(input.input_name).mapping_kind === 'Metadata Reference'" class="rule-field">
                  <label :for="`mapping-${input.input_name}-metadata`">Exact metadata reference</label>
                  <ChoiceSelect :id="`mapping-${input.input_name}-metadata`" :model-value="mappingFor(input.input_name).metadata_reference || ''" :options="metadataOptions(input)" placeholder="Choose governed pinned reference" :disabled="!metadataCompatible(input)" :invalid="Boolean(metadataError(input.input_name))" :described-by="metadataError(input.input_name) ? `mapping-${input.input_name}-metadata-error` : undefined" @update:model-value="chooseMetadata(input.input_name, $event)" />
                  <span v-if="!metadataCompatible(input)" class="rule-field__hint">Metadata references provide exactly one non-null string; choose another mapping kind for this input contract.</span>
                  <span v-if="mappingFor(input.input_name).metadata_revision" class="rule-field__hint">Schema {{ mappingFor(input.input_name).metadata_revision }} · content {{ mappingFor(input.input_name).metadata_content_revision || 'missing' }}</span>
                  <span v-if="mappingFor(input.input_name).metadata_checksum" class="rule-field__hint mono">Pinned {{ mappingFor(input.input_name).metadata_checksum }}</span>
                  <span v-if="metadataError(input.input_name)" :id="`mapping-${input.input_name}-metadata-error`" class="rule-field__error">{{ metadataError(input.input_name) }}</span>
                </div>
                <template v-else-if="mappingFor(input.input_name).mapping_kind === 'Upstream Application'">
                  <div class="rule-field">
                    <label :for="`mapping-${input.input_name}-upstream`">Exact upstream application</label>
                    <ChoiceSelect :id="`mapping-${input.input_name}-upstream`" :model-value="mappingFor(input.input_name).upstream_application || ''" :options="upstreamOptions(input)" placeholder="Choose compatible Published application" :invalid="Boolean(errorMap[`mappings.${input.input_name}.upstream_application`] || errorMap[`mappings.${input.input_name}.upstream_application_checksum`])" :described-by="errorMap[`mappings.${input.input_name}.upstream_application`] || errorMap[`mappings.${input.input_name}.upstream_application_checksum`] ? `mapping-${input.input_name}-upstream-error` : undefined" @update:model-value="chooseUpstream(input.input_name, $event)" />
                    <span v-if="mappingFor(input.input_name).upstream_application_checksum" class="rule-field__hint mono">Pinned {{ mappingFor(input.input_name).upstream_application_checksum }}</span>
                    <span v-if="errorMap[`mappings.${input.input_name}.upstream_application`] || errorMap[`mappings.${input.input_name}.upstream_application_checksum`]" :id="`mapping-${input.input_name}-upstream-error`" class="rule-field__error">{{ errorMap[`mappings.${input.input_name}.upstream_application`] || errorMap[`mappings.${input.input_name}.upstream_application_checksum`] }}</span>
                  </div>
                  <div class="rule-field">
                    <label :for="`mapping-${input.input_name}-upstream-output`">Named upstream output</label>
                    <ChoiceSelect :id="`mapping-${input.input_name}-upstream-output`" :model-value="mappingFor(input.input_name).upstream_output || ''" :options="upstreamOutputOptions(input, mappingFor(input.input_name).upstream_application)" placeholder="Choose compatible output port" :disabled="!mappingFor(input.input_name).upstream_application" :invalid="Boolean(errorMap[`mappings.${input.input_name}.upstream_output`])" :described-by="errorMap[`mappings.${input.input_name}.upstream_output`] ? `mapping-${input.input_name}-upstream-output-error` : undefined" @update:model-value="updateMapping(input.input_name, { upstream_output: $event })" />
                    <span v-if="errorMap[`mappings.${input.input_name}.upstream_output`]" :id="`mapping-${input.input_name}-upstream-output-error`" class="rule-field__error">{{ errorMap[`mappings.${input.input_name}.upstream_output`] }}</span>
                  </div>
                </template>
              </div>
            </article>
          </div>
        </Panel>

        <Panel title="Contextual outputs" note="Every Rule output is exposed exactly once. Type, cardinality, nullability, and grain are inherited; names and lineage labels are contextual.">
          <h3 id="application-outputs-heading" class="sr-only" tabindex="-1">Complete output mapping contract</h3>
          <div class="rule-mapping-list">
            <article v-for="output in rule.outputs" :key="output.output_name" class="rule-mapping-card">
              <header><div><p class="eyebrow">Rule output</p><h3>{{ output.label || output.output_name }}</h3><span class="mono">{{ output.output_name }} · {{ output.data_type }}{{ output.cardinality === 'Many' ? '[]' : '' }} · {{ output.nullable ? 'nullable' : 'non-null' }} · {{ draft.grain }}</span></div><Chip tone="kind">Inherited contract</Chip></header>
              <div class="rule-form-grid">
                <div class="rule-field"><label :for="`output-mapping-${output.output_name}`">Contextual name</label><input :id="`output-mapping-${output.output_name}`" class="rule-input mono" :value="outputMappingFor(output.output_name).contextual_name" :aria-invalid="Boolean(errorMap[`output_mappings.${output.output_name}.contextual_name`]) || undefined" :aria-describedby="errorMap[`output_mappings.${output.output_name}.contextual_name`] ? `output-mapping-${output.output_name}-error` : undefined" placeholder="has_required_account_id" @input="updateOutputMapping(output.output_name, { contextual_name: ($event.target as HTMLInputElement).value })" /><span v-if="errorMap[`output_mappings.${output.output_name}.contextual_name`]" :id="`output-mapping-${output.output_name}-error`" class="rule-field__error">{{ errorMap[`output_mappings.${output.output_name}.contextual_name`] }}</span></div>
                <div class="rule-field"><label :for="`output-mapping-${output.output_name}-label`">Lineage label <span class="rule-field__optional">Optional</span></label><input :id="`output-mapping-${output.output_name}-label`" class="rule-input" :value="outputMappingFor(output.output_name).contextual_label || ''" :aria-invalid="Boolean(errorMap[`output_mappings.${output.output_name}.contextual_label`]) || undefined" :aria-describedby="errorMap[`output_mappings.${output.output_name}.contextual_label`] ? `output-mapping-${output.output_name}-label-error` : undefined" placeholder="Has required account identifier" @input="updateOutputMapping(output.output_name, { contextual_label: ($event.target as HTMLInputElement).value })" /><span v-if="errorMap[`output_mappings.${output.output_name}.contextual_label`]" :id="`output-mapping-${output.output_name}-label-error`" class="rule-field__error">{{ errorMap[`output_mappings.${output.output_name}.contextual_label`] }}</span></div>
              </div>
            </article>
          </div>
        </Panel>

        <Panel title="Dependency DAG" note="Every upstream edge is an exact application revision, checksum, and named output. The backend rejects direct and indirect cycles.">
          <div v-if="draft.mappings.some((mapping) => mapping.mapping_kind === 'Upstream Application')" class="rule-definition-list">
            <article v-for="mapping in draft.mappings.filter((item) => item.mapping_kind === 'Upstream Application')" :key="mapping.input_name" class="rule-definition-row"><div class="rule-definition-row__title"><strong>{{ mapping.upstream_application || 'Upstream not selected' }} → {{ draft.application_code || 'this application' }}</strong><span>{{ mapping.upstream_output || 'output missing' }} → {{ mapping.input_name }}</span></div><div><Chip :tone="mapping.upstream_application_checksum ? 'published' : 'block'">{{ mapping.upstream_application_checksum ? 'Exact edge' : 'Floating edge blocked' }}</Chip><p class="dp-table__secondary mono">{{ mapping.upstream_application_checksum || 'No checksum' }}</p></div><span class="dp-table__secondary">{{ draft.grain || 'Grain missing' }}</span></article>
          </div>
          <p v-else class="rule-runtime"><span class="rule-runtime__mark" aria-hidden="true">0</span><span><strong>No upstream edges</strong><br />This application currently has no Rule Application dependencies.</span></p>
        </Panel>

        <Panel title="Adapter examples" note="Fabricated context is mapped first, then the exact pinned Rule is evaluated. Passing evidence is authoring-only.">
          <div id="application-test-editor-heading" tabindex="-1">
            <RuleApplicationTestEditor :tests="draft.tests || []" :context-fields="adapterContextFields" :outputs="contextualOutputs" :test-run="testRun" :loading="testing" :error="testError" :errors="errorMap" :can-run="canRunTests" @update:tests="draft.tests = $event" @run="runTests" />
          </div>
          <p v-if="!application?.name" class="rule-status rule-status--error"><strong>Save before running</strong><span>The backend must establish this Draft and explicitly grant adapter-test capability.</span></p>
        </Panel>
      </fieldset>

      <p v-if="success" class="rule-status" role="status" aria-live="polite">{{ success }}</p>
      <p v-if="reconciliationNotice" class="rule-status" role="status" aria-live="polite">{{ reconciliationNotice }}</p>
      <p v-if="actionError" class="rule-status rule-status--error" role="alert">{{ actionError }}</p>
      <p v-if="application?.state === 'Draft' && !testsPassing" class="rule-status rule-status--error"><strong>Publication gate closed</strong><span>Run every adapter example successfully against this exact Rule, context, mapping, and output draft.</span></p>

      <footer class="rule-builder__footer">
        <Btn @click="router.push({ name: 'data-platform.rule', params: { decision: rule.name } })">Back to Rule</Btn>
        <div class="rule-builder__footer-group">
          <Btn v-if="readOnly" :loading="versioning" :disabled="application?.capabilities?.can_create_version !== true && application?.capabilities?.can_upgrade !== true" @click="createVersion">Create next application version</Btn>
          <template v-else>
            <Btn :loading="saving" :disabled="!canEditApplication" @click="save">Save application draft</Btn>
            <Btn :loading="testing" :disabled="!canRunTests" @click="runTests">Run adapter examples</Btn>
            <Btn variant="primary" :loading="publishing" :disabled="!canPublish" @click="publish">Publish tested version</Btn>
          </template>
        </div>
      </footer>
    </template>
  </section>
</template>
