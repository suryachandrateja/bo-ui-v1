<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'

import DataPlatformNav from '../../components/data-platform/DataPlatformNav.vue'
import DefinitionHeader from '../../components/data-platform/DefinitionHeader.vue'
import Btn from '../../components/ui/Btn.vue'
import Chip from '../../components/ui/Chip.vue'
import Empty from '../../components/ui/Empty.vue'
import Panel from '../../components/ui/Panel.vue'
import * as dataPlatform from '../../lib/dataPlatformApi'

const props = defineProps<{ decision: string }>()
const router = useRouter()
const rule = ref<dataPlatform.RuleDetail | null>(null)
const usage = ref<dataPlatform.RuleUsedBy | null>(null)
const usageLoading = ref(false)
const usageError = ref('')
const testRun = ref<dataPlatform.RuleTestRun | null>(null)
const loading = ref(true)
const testing = ref(false)
const publishing = ref(false)
const versioning = ref(false)
const error = ref('')
const actionError = ref('')
const success = ref('')
let requestId = 0

const activeTests = computed(() => testRun.value?.summary ?? rule.value?.test_summary)
const canPublish = computed(() => {
  const tests = activeTests.value
  return rule.value?.state === 'Draft'
    && rule.value.contract_revision === 2
    && !rule.value.legacy
    && rule.value.capabilities?.can_publish === true
    && Boolean(tests?.total)
    && tests?.failed === 0
    && tests?.passed === tests?.total
})
const declaredEngine = computed(() => Boolean((rule.value?.engine?.evaluator || rule.value?.engine?.id) && (rule.value?.engine?.language_profile || rule.value?.engine?.profile)))
const engineLabel = computed(() => declaredEngine.value
  ? `${rule.value?.engine?.evaluator || rule.value?.engine?.id} · ${rule.value?.engine?.language_profile || rule.value?.engine?.profile}`
  : rule.value?.engine_profile || 'Legacy or external-only')

onMounted(load)
watch(() => props.decision, load)

async function load() {
  const current = ++requestId
  loading.value = true
  error.value = ''
  try {
    const detail = await dataPlatform.getRule(props.decision)
    if (current !== requestId) return
    rule.value = detail
    await loadUsage(current)
  } catch (caught) {
    if (current === requestId) error.value = caught instanceof Error ? caught.message : 'This rule could not be loaded.'
  } finally {
    if (current === requestId) loading.value = false
  }
}

async function loadUsage(current = requestId) {
  usageLoading.value = true
  usageError.value = ''
  usage.value = null
  try {
    const result = await dataPlatform.getRuleUsedBy(props.decision)
    if (current === requestId) usage.value = result
  } catch (caught) {
    if (current === requestId) usageError.value = caught instanceof Error ? caught.message : 'Usage evidence is unavailable.'
  } finally {
    if (current === requestId) usageLoading.value = false
  }
}

async function runTests() {
  if (!rule.value) return
  testing.value = true
  actionError.value = ''
  success.value = ''
  try {
    testRun.value = await dataPlatform.runRuleTests({ decision: rule.value.name })
    success.value = `${testRun.value.summary.passed} of ${testRun.value.summary.total} tests passed.`
  } catch (caught) {
    actionError.value = caught instanceof Error ? caught.message : 'The rule tests could not run.'
  } finally {
    testing.value = false
  }
}

async function publishRule() {
  if (!rule.value || !canPublish.value) return
  publishing.value = true
  actionError.value = ''
  try {
    await dataPlatform.publishDefinition('Ledger Decision', rule.value.name)
    success.value = 'Rule version published. Existing applications remain pinned to their exact versions.'
    await load()
  } catch (caught) {
    actionError.value = caught instanceof Error ? caught.message : 'The rule could not be published.'
  } finally {
    publishing.value = false
  }
}

async function createVersion() {
  if (!rule.value) return
  versioning.value = true
  actionError.value = ''
  try {
    const draft = await dataPlatform.createNextVersion('Ledger Decision', rule.value.name)
    await router.push({ name: 'data-platform.rule.edit', params: { decision: draft.name } })
  } catch (caught) {
    actionError.value = caught instanceof Error ? caught.message : 'A new draft version could not be created.'
  } finally {
    versioning.value = false
  }
}
</script>

<template>
  <section class="rule-page" aria-labelledby="rule-detail-heading">
    <DataPlatformNav />
    <div v-if="loading" class="dp-state" role="status"><span class="dp-state__spinner" aria-hidden="true" /><p>Loading rule evidence…</p></div>
    <div v-else-if="error" class="dp-state dp-state--error" role="alert"><p>{{ error }}</p><Btn size="sm" @click="load">Try again</Btn></div>

    <template v-else-if="rule">
      <DefinitionHeader
        heading-id="rule-detail-heading"
        section="Rule"
        :label="rule.label"
        :code="rule.code"
        :version="rule.version"
        :state="rule.state"
        :description="rule.description"
        :grain="rule.grain"
        :checksum="rule.checksum"
      />

      <div class="rule-page__actions">
        <Btn :loading="testing" :disabled="rule.capabilities?.can_test !== true || !declaredEngine" @click="runTests">Run tests</Btn>
        <Btn v-if="rule.state === 'Draft'" :disabled="rule.contract_revision !== 2 || rule.legacy || rule.capabilities?.can_edit !== true" @click="router.push({ name: 'data-platform.rule.edit', params: { decision: rule.name } })">Edit draft</Btn>
        <Btn v-if="rule.state === 'Draft'" variant="primary" :disabled="!canPublish" :loading="publishing" @click="publishRule">Publish version</Btn>
        <Btn v-if="rule.state === 'Published'" :loading="versioning" :disabled="rule.contract_revision !== 2 || rule.legacy || rule.capabilities?.can_create_version !== true" @click="createVersion">Create next version</Btn>
        <Btn v-if="rule.state === 'Published'" variant="primary" :disabled="rule.contract_revision !== 2 || rule.legacy || rule.capabilities?.can_apply !== true" @click="router.push({ name: 'data-platform.rule.application.new', params: { decision: rule.name } })">Apply rule</Btn>
      </div>
      <p v-if="success" class="rule-status" role="status">{{ success }}</p>
      <p v-if="actionError" class="rule-status rule-status--error" role="alert">{{ actionError }}</p>
      <div v-if="rule.capabilities?.reasons?.length" class="rule-status rule-status--error" role="alert"><strong>Backend capability boundary</strong><span v-for="reason in rule.capabilities.reasons" :key="reason">{{ reason }}</span></div>
      <div v-if="rule.legacy || !rule.contract_revision" class="rule-status rule-status--error" role="status"><strong>Legacy v1 — read only</strong><span>This source-bound decision is preserved for history. It is not reinterpreted as a reusable Rule; conversion must copy it into a reviewed v2 draft.</span></div>

      <Panel title="Output expressions" note="Every ordered output owns readable governed logic. XML is not the authoring surface.">
        <div class="rule-runtime" :class="{ 'rule-runtime--blocked': !declaredEngine }"><span class="rule-runtime__mark" aria-hidden="true">{{ declaredEngine ? 'A' : '!' }}</span><div><strong>{{ engineLabel }}</strong><p v-if="declaredEngine && rule.engine?.authoring_only">Authoring-only evaluator. This validates rule evidence; it does not imply production or Ask execution readiness.</p><p v-else-if="declaredEngine">Backend-declared evaluator. Unsupported expressions fail explicitly; full DMN conformance is not implied.</p><p v-else>The backend has not declared a compatible authoring evaluator for this version.</p></div></div>
        <div class="rule-definition-list">
          <article v-for="output in rule.outputs" :key="output.output_name" class="rule-output-expression"><div><strong>{{ output.label || output.output_name }}</strong><span class="mono">{{ output.output_name }} · {{ output.data_type }}{{ output.cardinality === 'Many' ? '[]' : '' }}</span></div><pre class="rule-expression">{{ output.expression || (rule.outputs.length === 1 ? rule.feel_expression || rule.expression : '') || 'No expression defined.' }}</pre></article>
        </div>
      </Panel>

      <div class="rule-split">
        <Panel title="Typed inputs" note="Applications must satisfy this source-agnostic contract." flush>
          <div v-if="rule.inputs.length" class="dp-table-wrap"><table class="dp-table"><caption class="sr-only">Rule input contract</caption><thead><tr><th scope="col">Input</th><th scope="col">Type</th><th scope="col">Cardinality</th><th scope="col">Presence</th><th scope="col">Null</th></tr></thead><tbody><tr v-for="input in rule.inputs" :key="input.input_name"><td><span class="dp-table__primary">{{ input.label }}</span><span class="dp-table__secondary mono">{{ input.input_name }}</span></td><td>{{ input.data_type }}</td><td>{{ input.cardinality || 'Unspecified' }}</td><td>{{ input.required ? 'Required' : 'Optional' }}</td><td>{{ input.nullable == null ? 'Unknown' : input.nullable ? 'Nullable' : 'Non-null' }}</td></tr></tbody></table></div>
          <Empty v-else title="No inputs" hint="This rule version has no typed input contract." />
        </Panel>
        <Panel title="Typed outputs" note="Consumers pin the complete ordered multi-output contract with the Rule checksum." flush>
          <div v-if="rule.outputs.length" class="dp-table-wrap"><table class="dp-table"><caption class="sr-only">Rule output contract</caption><thead><tr><th scope="col">Output</th><th scope="col">Type</th><th scope="col">Cardinality</th><th scope="col">Null</th></tr></thead><tbody><tr v-for="output in rule.outputs" :key="output.output_name"><td><span class="dp-table__primary">{{ output.label }}</span><span class="dp-table__secondary mono">{{ output.output_name }}</span></td><td>{{ output.data_type }}</td><td>{{ output.cardinality || 'Unspecified' }}</td><td>{{ output.nullable == null ? 'Unknown' : output.nullable ? 'Nullable' : 'Non-null' }}</td></tr></tbody></table></div>
          <Empty v-else title="No outputs" hint="This rule version has no typed output contract." />
        </Panel>
      </div>

      <Panel title="Executable tests" :note="`${activeTests?.passed ?? 0} of ${activeTests?.total ?? 0} passing on ${testRun?.engine?.language_profile || testRun?.engine?.profile || testRun?.engine_profile || engineLabel}.`" flush>
        <div v-if="(testRun?.cases || rule.test_results)?.length" class="dp-table-wrap"><table class="dp-table"><caption class="sr-only">Executable rule test results</caption><thead><tr><th scope="col">Scenario</th><th scope="col">Expected</th><th scope="col">Actual</th><th scope="col">Result</th></tr></thead><tbody><tr v-for="result in (testRun?.cases || rule.test_results)" :key="result.case_name"><td>{{ result.case_name }}</td><td class="mono">{{ JSON.stringify(result.expected) }}</td><td class="mono">{{ result.error || JSON.stringify(result.actual) }}</td><td><Chip :tone="result.passed ? 'allow' : 'block'">{{ result.passed ? 'Passed' : 'Failed' }}</Chip></td></tr></tbody></table></div>
        <Empty v-else title="Tests have not run" hint="Run the scenarios to produce executable evidence before publishing." />
      </Panel>

      <Panel title="Direct applications" note="Each application pins this exact published checksum. A newer version never upgrades a consumer automatically.">
        <div v-if="usageLoading" class="dp-state" role="status"><span class="dp-state__spinner" aria-hidden="true" /><p>Loading usage evidence…</p></div>
        <div v-else-if="usageError" class="dp-state dp-state--error" role="alert"><p>Usage is unavailable; zero consumers cannot be assumed.</p><span>{{ usageError }}</span><Btn size="sm" @click="loadUsage()">Retry usage</Btn></div>
        <div v-else-if="usage?.applications.length" class="rule-definition-list">
          <article v-for="application in usage.applications" :key="application.name" class="rule-definition-row">
            <div class="rule-definition-row__title"><strong>{{ application.label }}</strong><span>{{ application.application_code || application.name }}</span></div>
            <div><Chip :tone="application.upgrade_available ? 'warn' : 'published'">{{ application.upgrade_available ? 'Upgrade available' : 'Exact pin current' }}</Chip><p class="dp-table__secondary mono">{{ application.pinned_rule_checksum || 'No checksum' }}</p></div>
            <Btn size="sm" @click="router.push({ name: 'data-platform.rule.application', params: { application: application.name } })">Open mapping</Btn>
          </article>
        </div>
        <Empty v-else title="No direct applications" hint="This reusable rule is not mapped into a data context yet." />
        <div class="rule-used-by-products">
          <header class="rule-editor-head"><div><h3>Application DAG edges</h3><p>Exact upstream and downstream ports around applications of this Rule version.</p></div></header>
          <div v-if="[...(usage?.upstream_edges || []), ...(usage?.downstream_edges || [])].length" class="rule-definition-list">
            <article v-for="(edge, index) in [...(usage?.upstream_edges || []), ...(usage?.downstream_edges || [])]" :key="`${edge.from_application}-${edge.to_application}-${edge.from_output}-${edge.to_input}-${index}`" class="rule-definition-row">
              <div class="rule-definition-row__title"><strong>{{ edge.from_label || edge.from_application }} → {{ edge.to_label || edge.to_application }}</strong><span>v{{ edge.from_version ?? '?' }} {{ edge.from_output || 'output' }} → v{{ edge.to_version ?? '?' }} {{ edge.to_input || 'input' }}</span></div>
              <div><Chip :tone="edge.from_checksum ? 'published' : 'block'">{{ edge.from_checksum ? 'Exact edge' : 'Missing pin' }}</Chip><p class="dp-table__secondary mono">{{ edge.from_checksum || 'Checksum unavailable' }}</p></div>
              <span class="dp-table__secondary">Version-pinned DAG</span>
            </article>
          </div>
          <p v-else-if="usage && usage.transitive_complete !== true" class="rule-status rule-status--error"><strong>DAG evidence not returned</strong><span>No-edge status cannot be assumed without a complete dependency response.</span></p>
          <Empty v-else title="No application DAG edges" hint="Direct applications of this Rule do not currently compose with other applications." />
        </div>
        <div class="rule-used-by-products">
          <header class="rule-editor-head"><div><h3>Transitive data products</h3><p>Products are consumers through exact Rule Application pins.</p></div></header>
          <div v-if="usage?.products?.length" class="rule-definition-list">
            <article v-for="product in usage.products" :key="product.name" class="rule-definition-row">
              <div class="rule-definition-row__title"><strong>{{ product.label }}</strong><span>{{ product.code || product.name }} · v{{ product.version ?? '?' }}</span></div>
              <div><Chip :tone="product.state === 'Published' ? 'published' : 'neutral'">{{ product.state || 'State unavailable' }}</Chip><p class="dp-table__secondary mono">{{ product.pinned_application_checksum || 'Application checksum unavailable' }}</p></div>
              <span class="dp-table__secondary">via application v{{ product.application_version ?? '?' }}</span>
            </article>
          </div>
          <p v-else-if="usage && usage.transitive_complete !== true" class="rule-status rule-status--error"><strong>Transitive evidence not returned</strong><span>Zero downstream products cannot be assumed from direct application usage alone.</span></p>
          <Empty v-else title="No transitive data products" hint="The complete usage graph reports no data-product consumers." />
        </div>
      </Panel>

      <Panel title="Version evidence" note="Published versions coexist. Creating v2 does not retire v1 or move its consumers." flush>
        <div v-if="usageLoading" class="dp-state" role="status"><span class="dp-state__spinner" aria-hidden="true" /><p>Loading version evidence…</p></div>
        <div v-else-if="usageError" class="dp-state dp-state--error" role="alert"><p>Version evidence is unavailable.</p><Btn size="sm" @click="loadUsage()">Retry evidence</Btn></div>
        <div v-else-if="usage?.versions?.length" class="dp-table-wrap"><table class="dp-table"><caption class="sr-only">Rule version history</caption><thead><tr><th scope="col">Version</th><th scope="col">State</th><th scope="col">Checksum</th><th scope="col">Modified</th></tr></thead><tbody><tr v-for="version in usage.versions" :key="version.name"><td class="mono">v{{ version.version }}</td><td>{{ version.state }}</td><td class="mono">{{ version.checksum || 'Not available' }}</td><td>{{ version.modified || 'Not available' }}</td></tr></tbody></table></div>
        <Empty v-else title="No version history returned" hint="This exact version remains identified by its checksum above." />
      </Panel>
    </template>
  </section>
</template>
