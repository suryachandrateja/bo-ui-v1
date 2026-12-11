<script setup lang="ts">
import { onMounted, ref, watch } from 'vue'

import DataPlatformNav from '../../components/data-platform/DataPlatformNav.vue'
import DefinitionHeader from '../../components/data-platform/DefinitionHeader.vue'
import Btn from '../../components/ui/Btn.vue'
import Chip from '../../components/ui/Chip.vue'
import Empty from '../../components/ui/Empty.vue'
import Panel from '../../components/ui/Panel.vue'
import * as dataPlatform from '../../lib/dataPlatformApi'

const props = defineProps<{ source: string }>()

const definition = ref<dataPlatform.DataSourceDetail | null>(null)
const loading = ref(true)
const error = ref('')
let loadRequest = 0

onMounted(load)
watch(() => props.source, load)

async function load() {
  const request = ++loadRequest
  loading.value = true
  error.value = ''
  try {
    const result = await dataPlatform.getSource(props.source)
    if (request === loadRequest) definition.value = result
  } catch (caught) {
    if (request === loadRequest) {
      error.value = caught instanceof Error ? caught.message : 'This source definition could not be loaded.'
    }
  } finally {
    if (request === loadRequest) loading.value = false
  }
}

function stateTone(state: dataPlatform.DefinitionState) {
  if (state === 'Published') return 'published' as const
  if (state === 'Draft') return 'draft' as const
  return 'neutral' as const
}
</script>

<template>
  <section class="dp-page" aria-labelledby="source-heading">
    <DataPlatformNav />

    <div v-if="loading" class="dp-state" role="status" aria-live="polite">
      <span class="dp-state__spinner" aria-hidden="true" />
      <p>Loading source definition…</p>
    </div>
    <div v-else-if="error" class="dp-state dp-state--error" role="alert">
      <p>{{ error }}</p>
      <Btn size="sm" @click="load">Try again</Btn>
    </div>

    <template v-else-if="definition">
      <DefinitionHeader
        heading-id="source-heading"
        section="Source"
        :label="definition.label"
        :code="definition.code"
        :version="definition.version"
        :state="definition.state"
        :description="definition.description"
        :grain="definition.grain"
        :checksum="definition.checksum"
        :fabricated="definition.fabricated"
      />

      <aside class="dp-boundary" aria-label="Source data boundary">
        <span class="dp-boundary__mark" aria-hidden="true">D</span>
        <div>
          <strong>Contract and profile—not a row store</strong>
          <p>Field examples below are explicitly synthetic. Delivered records remain at the external location.</p>
        </div>
      </aside>

      <dl class="dp-facts">
        <div>
          <dt>Connector</dt>
          <dd>{{ definition.connector_type || 'Not set' }}</dd>
        </div>
        <div>
          <dt>Format</dt>
          <dd>{{ definition.data_format || 'Not set' }}</dd>
        </div>
        <div>
          <dt>External location pattern</dt>
          <dd class="mono">{{ definition.external_locator_pattern || 'Not set' }}</dd>
        </div>
      </dl>

      <Panel
        title="Field contract"
        note="The contract fixes field meaning and data types at this definition version. Example values are fabricated documentation only."
        flush
      >
        <div v-if="definition.fields?.length" class="dp-table-wrap">
          <table class="dp-table">
            <caption class="sr-only">Source field contract and fabricated examples</caption>
            <thead>
              <tr>
                <th scope="col">Field</th>
                <th scope="col">Type</th>
                <th scope="col">Requirement</th>
                <th scope="col">Classification</th>
                <th scope="col">Synthetic example</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="field in definition.fields" :key="field.field_name">
                <td>
                  <span class="dp-table__primary">{{ field.label || field.field_name }}</span>
                  <span class="dp-table__secondary mono">{{ field.field_name }}</span>
                </td>
                <td class="mono">{{ field.data_type }}</td>
                <td>
                  {{ field.nullable ? 'Nullable' : 'Required' }}
                  <span v-if="field.key_order" class="dp-table__secondary">Key {{ field.key_order }}</span>
                </td>
                <td>{{ field.classification || 'Unclassified' }}</td>
                <td class="mono">{{ field.synthetic_example || '—' }}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <Empty v-else title="No fields defined" hint="This source version does not yet expose a field contract." />
      </Panel>

      <Panel
        title="Logical bindings"
        note="Bindings translate source-specific fields into stable logical inputs and metadata references."
      >
        <div v-if="definition.bindings?.length" class="dp-definition-grid">
          <article v-for="binding in definition.bindings" :key="binding.name" class="dp-definition-card">
            <div class="dp-definition-card__top">
              <span class="dp-definition-card__kind">{{ binding.entity_code || 'Binding' }}</span>
              <Chip :tone="stateTone(binding.state)" mono>{{ binding.state }} · v{{ binding.version }}</Chip>
            </div>
            <h3>{{ binding.label }}</h3>
            <p class="dp-definition-card__code">{{ binding.code }}</p>
            <p v-if="binding.metadata_scope" class="dp-definition-card__description">
              Metadata: {{ binding.metadata_scope.display_label || binding.metadata_scope.label || binding.metadata_scope.target }}
            </p>
            <div class="dp-definition-card__facts">
              <span>Versioned binding</span>
              <span>{{ binding.grain || 'Grain not set' }}</span>
            </div>
          </article>
        </div>
        <Empty v-else title="No logical bindings" hint="This source has not yet been mapped into a governed entity." />
      </Panel>

      <Panel
        title="Governed relations"
        note="Joins and metadata bridges declare how this source participates in the vertical configuration."
        flush
      >
        <div v-if="definition.relations?.length" class="dp-table-wrap">
          <table class="dp-table">
            <caption class="sr-only">Governed joins and metadata bridges for this source</caption>
            <thead><tr><th scope="col">Relation</th><th scope="col">Kind</th><th scope="col">From</th><th scope="col">To</th></tr></thead>
            <tbody>
              <tr v-for="relation in definition.relations" :key="relation.name">
                <td><span class="dp-table__primary">{{ relation.label }}</span><span class="dp-table__secondary mono">{{ relation.code }}@{{ relation.version }}</span></td>
                <td>{{ relation.relation_kind || 'Not set' }}</td>
                <td class="mono">{{ relation.from_label }}{{ relation.from_code ? `.${relation.from_code}` : '' }}</td>
                <td class="mono">{{ relation.to_label }}{{ relation.to_code ? `.${relation.to_code}` : '' }}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <Empty v-else title="No governed relations" hint="No join or metadata bridge currently references this source's bindings." />
      </Panel>

      <Panel title="Delivery evidence" note="External pointers and profiles only; no source rows are displayed or retained." flush>
        <div v-if="definition.deliveries?.length" class="dp-table-wrap">
          <table class="dp-table">
            <caption class="sr-only">External delivery manifest evidence for this source</caption>
            <thead><tr><th scope="col">Manifest</th><th scope="col">External pointer</th><th scope="col">Coverage</th><th scope="col">Records</th><th scope="col">State</th></tr></thead>
            <tbody>
              <tr v-for="delivery in definition.deliveries" :key="delivery.name">
                <td class="mono">{{ delivery.name }}</td>
                <td class="mono">{{ delivery.external_uri || 'Not recorded' }}</td>
                <td>{{ delivery.coverage_start || 'Open' }} → {{ delivery.coverage_end || 'Open' }}</td>
                <td class="tnum">{{ delivery.record_count ?? 'Profile only' }}</td>
                <td><Chip :tone="delivery.fabricated ? 'warn' : 'neutral'">{{ delivery.fabricated ? 'Fabricated' : (delivery.state || 'Recorded') }}</Chip></td>
              </tr>
            </tbody>
          </table>
        </div>
        <Empty v-else title="No accepted deliveries" hint="Delivery manifests will appear here after validation." />
      </Panel>
    </template>
  </section>
</template>
