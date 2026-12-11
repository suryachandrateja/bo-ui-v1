<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'

import DataPlatformNav from '../../components/data-platform/DataPlatformNav.vue'
import DefinitionHeader from '../../components/data-platform/DefinitionHeader.vue'
import Btn from '../../components/ui/Btn.vue'
import Empty from '../../components/ui/Empty.vue'
import Panel from '../../components/ui/Panel.vue'
import * as dataPlatform from '../../lib/dataPlatformApi'

const props = defineProps<{ product: string }>()

const definition = ref<dataPlatform.DataProductDetail | null>(null)
const loading = ref(true)
const error = ref('')
let loadRequest = 0

const ready = computed(() => Boolean(definition.value?.readiness?.ready && definition.value?.readiness?.ask_enabled))

onMounted(load)
watch(() => props.product, load)

async function load() {
  const request = ++loadRequest
  loading.value = true
  error.value = ''
  try {
    const result = await dataPlatform.getProduct(props.product)
    if (request === loadRequest) definition.value = result
  } catch (caught) {
    if (request === loadRequest) {
      error.value = caught instanceof Error ? caught.message : 'This governed output could not be loaded.'
    }
  } finally {
    if (request === loadRequest) loading.value = false
  }
}

function checkClass(check: dataPlatform.ReadinessCheck) {
  return check.passed ? 'dp-check--passed' : 'dp-check--blocked'
}
</script>

<template>
  <section class="dp-page" aria-labelledby="product-heading">
    <DataPlatformNav />

    <div v-if="loading" class="dp-state" role="status" aria-live="polite">
      <span class="dp-state__spinner" aria-hidden="true" />
      <p>Loading governed output…</p>
    </div>
    <div v-else-if="error" class="dp-state dp-state--error" role="alert">
      <p>{{ error }}</p>
      <Btn size="sm" @click="load">Try again</Btn>
    </div>

    <template v-else-if="definition">
      <DefinitionHeader
        heading-id="product-heading"
        section="Output"
        :label="definition.label"
        :code="definition.code"
        :version="definition.version"
        :state="definition.state"
        :description="definition.description"
        :grain="definition.grain"
        :checksum="definition.checksum"
      />

      <aside class="dp-boundary" :class="{ 'dp-boundary--ready': ready }" aria-live="polite">
        <span class="dp-boundary__mark" aria-hidden="true">{{ ready ? '✓' : '!' }}</span>
        <div>
          <strong>{{ ready ? 'Ready for governed execution' : 'Ask is gated' }}</strong>
          <p v-if="ready">All configured publication and execution checks passed. Results still retain versioned lineage.</p>
          <p v-else>This output remains visible for review, but cannot be executed from Ask until every blocker is resolved.</p>
        </div>
      </aside>

      <dl class="dp-facts">
        <div><dt>Execution mode</dt><dd>{{ definition.execution_mode || 'Not set' }}</dd></div>
        <div><dt>Metadata scope</dt><dd>{{ definition.scope?.display_label || definition.scope?.label || definition.scope?.target || 'Not set' }}</dd></div>
        <div><dt>Governed question</dt><dd>{{ definition.question || 'Not set' }}</dd></div>
      </dl>

      <Panel
        title="Readiness checks"
        note="Readiness is deterministic. Draft or missing dependencies keep execution disabled even when the question is understood."
      >
        <ul v-if="definition.readiness?.checks?.length" class="dp-checks">
          <li
            v-for="check in definition.readiness.checks"
            :key="check.code"
            class="dp-check"
            :class="checkClass(check)"
          >
            <span class="dp-check__mark" aria-hidden="true">{{ check.passed ? '✓' : '!' }}</span>
            <div>
              <strong>{{ check.label }} · {{ check.passed ? 'Passed' : 'Blocked' }}</strong>
              <p v-if="check.detail">{{ check.detail }}</p>
            </div>
          </li>
        </ul>
        <Empty v-else title="No readiness assessment" hint="The output cannot progress to Ask until checks are defined." />
      </Panel>

      <Panel title="Pinned inputs" note="Every dependency resolves to an exact definition version." flush>
        <div v-if="definition.inputs?.length" class="dp-table-wrap">
          <table class="dp-table">
            <caption class="sr-only">Version-pinned definitions used by this governed output</caption>
            <thead><tr><th scope="col">Role</th><th scope="col">Definition type</th><th scope="col">Definition</th><th scope="col">Pinned checksum</th></tr></thead>
            <tbody>
              <tr v-for="(input, index) in definition.inputs" :key="`${input.role}-${input.definition_name || index}`">
                <td>{{ input.role }}</td>
                <td>{{ input.definition_doctype }}</td>
                <td class="mono">{{ input.definition_name }}</td>
                <td class="mono">{{ input.pinned_checksum || 'Not pinned' }}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <Empty v-else title="No pinned inputs" hint="A governed output must identify its versioned dependencies." />
      </Panel>

      <Panel title="Output contract" note="The output schema is configuration; result rows remain outside the Frappe control plane." flush>
        <div v-if="definition.outputs?.length" class="dp-table-wrap">
          <table class="dp-table">
            <caption class="sr-only">Output field contract</caption>
            <thead><tr><th scope="col">Field</th><th scope="col">Type</th><th scope="col">Meaning</th></tr></thead>
            <tbody>
              <tr v-for="field in definition.outputs" :key="field.field_name">
                <td><span class="dp-table__primary">{{ field.label || field.field_name }}</span><span class="dp-table__secondary mono">{{ field.field_name }}</span></td>
                <td class="mono">{{ field.data_type || 'Not set' }}</td>
                <td>{{ field.description || 'Not documented' }}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <Empty v-else title="No output fields" hint="The result contract is not defined yet." />
      </Panel>

    </template>
  </section>
</template>

<style scoped>
.dp-boundary--ready {
  border-color: var(--allow-rule);
  background: var(--allow-wash);
}

.dp-boundary--ready .dp-boundary__mark { border-color: var(--allow-rule); color: var(--allow); }
.dp-boundary--ready strong { color: var(--allow); }
</style>
