<script setup lang="ts">
import { computed } from 'vue'

import type {
  RuleApplicationTestScenario,
  RuleInputContract,
  RuleOutputContract,
  RuleTestRun,
  RuleTestScenario,
} from '../../lib/dataPlatformApi'
import RuleTestEditor from './RuleTestEditor.vue'

const props = withDefaults(defineProps<{
  tests: RuleApplicationTestScenario[]
  contextFields: RuleInputContract[]
  outputs: RuleOutputContract[]
  testRun?: RuleTestRun | null
  loading?: boolean
  error?: string
  errors?: Record<string, string>
  canRun?: boolean
}>(), { errors: () => ({}), canRun: true })

const emit = defineEmits<{
  'update:tests': [value: RuleApplicationTestScenario[]]
  run: []
}>()

const editorTests = computed<RuleTestScenario[]>(() => props.tests.map((test) => ({
  case_name: test.case_name,
  description: test.description,
  inputs: test.context,
  expected: test.expected,
})))

const editorErrors = computed(() => Object.fromEntries(Object.entries(props.errors).map(([path, message]) => [
  path.replace(/\.context\./, '.inputs.'),
  message,
])))

function updateTests(value: RuleTestScenario[]) {
  emit('update:tests', value.map((test) => ({
    case_name: test.case_name,
    description: test.description,
    context: test.inputs,
    expected: test.expected,
  })))
}
</script>

<template>
  <RuleTestEditor
    :tests="editorTests"
    :inputs="contextFields"
    :outputs="outputs"
    :test-run="testRun"
    :loading="loading"
    :error="error"
    :errors="editorErrors"
    :can-run="canRun"
    @update:tests="updateTests"
    @run="emit('run')"
  />
</template>
