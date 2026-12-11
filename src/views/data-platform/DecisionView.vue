<script setup lang="ts">
import { onMounted, ref, watch } from 'vue'

import DataPlatformNav from '../../components/data-platform/DataPlatformNav.vue'
import DefinitionHeader from '../../components/data-platform/DefinitionHeader.vue'
import Btn from '../../components/ui/Btn.vue'
import Chip from '../../components/ui/Chip.vue'
import Empty from '../../components/ui/Empty.vue'
import Panel from '../../components/ui/Panel.vue'
import * as dataPlatform from '../../lib/dataPlatformApi'

const props = defineProps<{ decision: string }>()

const definition = ref<dataPlatform.DecisionDetail | null>(null)
const loading = ref(true)
const error = ref('')
let loadRequest = 0

onMounted(load)
watch(() => props.decision, load)

async function load() {
  const request = ++loadRequest
  loading.value = true
  error.value = ''
  try {
    const result = await dataPlatform.getDecision(props.decision)
    if (request === loadRequest) definition.value = result
  } catch (caught) {
    if (request === loadRequest) {
      error.value = caught instanceof Error ? caught.message : 'This decision definition could not be loaded.'
    }
  } finally {
    if (request === loadRequest) loading.value = false
  }
}

</script>

<template>
  <section class="dp-page" aria-labelledby="decision-heading">
    <DataPlatformNav />

    <div v-if="loading" class="dp-state" role="status" aria-live="polite">
      <span class="dp-state__spinner" aria-hidden="true" />
      <p>Loading decision definition…</p>
    </div>
    <div v-else-if="error" class="dp-state dp-state--error" role="alert">
      <p>{{ error }}</p>
      <Btn size="sm" @click="load">Try again</Btn>
    </div>

    <template v-else-if="definition">
      <DefinitionHeader
        heading-id="decision-heading"
        section="Decision"
        :label="definition.label"
        :code="definition.code"
        :version="definition.version"
        :state="definition.state"
        :description="definition.description"
        :grain="definition.grain"
        :checksum="definition.checksum"
      />

      <dl class="dp-facts">
        <div><dt>Decision kind</dt><dd>{{ definition.decision_kind || 'Not set' }}</dd></div>
        <div><dt>Hit policy</dt><dd>{{ definition.hit_policy || 'Not set' }}</dd></div>
        <div><dt>Runtime</dt><dd>DMN / FEEL</dd></div>
      </dl>

      <Panel
        title="Logical inputs"
        note="Decision inputs resolve through governed bindings. They do not address physical delivery rows directly."
        flush
      >
        <div v-if="definition.inputs?.length" class="dp-table-wrap">
          <table class="dp-table">
            <caption class="sr-only">Logical inputs for this decision definition</caption>
            <thead><tr><th scope="col">Input</th><th scope="col">Binding</th><th scope="col">Field</th><th scope="col">Type</th><th scope="col">Requirement</th></tr></thead>
            <tbody>
              <tr v-for="input in definition.inputs" :key="input.input_name">
                <td><span class="dp-table__primary">{{ input.label || input.input_name }}</span><span class="dp-table__secondary mono">{{ input.input_name }}</span></td>
                <td class="mono">{{ input.source_binding || 'Not set' }}</td>
                <td class="mono">{{ input.source_field || 'Not set' }}</td>
                <td>{{ input.data_type || 'Not set' }}</td>
                <td>{{ input.required ? 'Required' : 'Optional' }}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <Empty v-else title="No logical inputs" hint="This decision has no configured inputs yet." />
      </Panel>

      <Panel
        title="Definition tests"
        note="Fabricated examples make expected behavior reviewable before a definition can be promoted."
        flush
      >
        <div v-if="definition.tests?.length" class="dp-table-wrap">
          <table class="dp-table">
            <caption class="sr-only">Fabricated test cases for this decision definition</caption>
            <thead><tr><th scope="col">Scenario</th><th scope="col">Fabricated inputs</th><th scope="col">Expected output</th><th scope="col">Status</th></tr></thead>
            <tbody>
              <tr v-for="(test, index) in definition.tests" :key="test.test_name || index">
                <td>{{ test.label || test.test_name || `Scenario ${index + 1}` }}</td>
                <td class="mono">{{ test.inputs || 'Not documented' }}</td>
                <td class="mono">{{ test.expected_output || 'Not documented' }}</td>
                <td><Chip :tone="test.status === 'Passed' ? 'allow' : test.status === 'Failed' ? 'block' : 'neutral'">{{ test.status || 'Defined' }}</Chip></td>
              </tr>
            </tbody>
          </table>
        </div>
        <Empty v-else title="No definition tests" hint="Tests are required before this logic can be treated as execution-ready." />
      </Panel>

      <Panel title="DMN definition" note="Canonical, versioned decision source. This workspace does not interpret free-form AI rules.">
        <details>
          <summary>Inspect DMN XML</summary>
          <pre class="dp-code">{{ definition.dmn_xml || 'No DMN XML recorded for this definition.' }}</pre>
        </details>
      </Panel>

    </template>
  </section>
</template>
