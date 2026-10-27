<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink } from 'vue-router'

import type { LandscapePath } from '../../lib/api'
import Chip from '../ui/Chip.vue'
import Empty from '../ui/Empty.vue'
import Panel from '../ui/Panel.vue'

type LandscapeArea = {
  name: string
  label: string
  objectCount: number
}

type Point = LandscapeArea & { x: number; y: number }

const props = defineProps<{
  areas: LandscapeArea[]
  paths: LandscapePath[]
  connectionsUnavailable?: boolean
}>()

const WIDTH = 1000
const HEIGHT = 410
const NODE_WIDTH = 176
const NODE_HEIGHT = 62

const points = computed<Point[]>(() => {
  const count = props.areas.length
  if (!count) return []
  if (count === 1) return [{ ...props.areas[0], x: WIDTH / 2, y: HEIGHT / 2 }]

  const radiusX = count <= 4 ? 330 : 385
  const radiusY = count <= 4 ? 120 : 148
  return props.areas.map((area, index) => {
    const angle = -Math.PI / 2 + (index * Math.PI * 2) / count
    return {
      ...area,
      x: WIDTH / 2 + Math.cos(angle) * radiusX,
      y: HEIGHT / 2 + Math.sin(angle) * radiusY,
    }
  })
})

const pointByName = computed(() => new Map(points.value.map((point) => [point.name, point])))

const relationships = computed(() => {
  const visible = new Set(props.areas.map((area) => area.name))
  const grouped = new Map<
    string,
    { source: string; target: string; labels: Set<string>; count: number }
  >()

  for (const path of props.paths) {
    if (!visible.has(path.source_kind) || !visible.has(path.target_kind)) continue
    const key = `${path.source_kind}\u0000${path.target_kind}`
    const current = grouped.get(key) ?? {
      source: path.source_kind,
      target: path.target_kind,
      labels: new Set<string>(),
      count: 0,
    }
    for (const relationship of path.relationships ?? []) current.labels.add(relationship)
    current.count += path.connection_count
    grouped.set(key, current)
  }

  return [...grouped.values()].map((relationship) => ({
    ...relationship,
    label: [...relationship.labels].filter(Boolean).slice(0, 2).join(' · ') || 'configured connections',
    sourcePoint: pointByName.value.get(relationship.source),
    targetPoint: pointByName.value.get(relationship.target),
  }))
})

const graphReady = computed(
  () => props.areas.length > 1 && props.areas.length <= 10 && relationships.value.length > 0,
)

function edgePath(source: Point, target: Point) {
  if (source.name === target.name) {
    const direction = source.y < HEIGHT / 2 ? -1 : 1
    return [
      `M ${source.x - 48} ${source.y}`,
      `C ${source.x - 118} ${source.y + direction * 86}`,
      `${source.x + 118} ${source.y + direction * 86}`,
      `${source.x + 48} ${source.y}`,
    ].join(' ')
  }

  const dx = target.x - source.x
  const dy = target.y - source.y
  const distance = Math.max(Math.sqrt(dx * dx + dy * dy), 1)
  const sourceInset = Math.min(NODE_WIDTH / 2, distance / 4)
  const targetInset = Math.min(NODE_WIDTH / 2 + 9, distance / 4)
  const startX = source.x + (dx / distance) * sourceInset
  const startY = source.y + (dy / distance) * Math.min(NODE_HEIGHT / 2, sourceInset)
  const endX = target.x - (dx / distance) * targetInset
  const endY = target.y - (dy / distance) * Math.min(NODE_HEIGHT / 2, targetInset)
  const bend = Math.min(34, distance * 0.08)
  const controlX = (startX + endX) / 2 - (dy / distance) * bend
  const controlY = (startY + endY) / 2 + (dx / distance) * bend
  return `M ${startX} ${startY} Q ${controlX} ${controlY} ${endX} ${endY}`
}

function labelPoint(source: Point, target: Point) {
  if (source.name === target.name) {
    return {
      x: source.x,
      y: source.y + (source.y < HEIGHT / 2 ? -68 : 68),
    }
  }
  return {
    x: (source.x + target.x) / 2,
    y: (source.y + target.y) / 2,
  }
}

function shortLabel(value: string, limit = 25) {
  return value.length > limit ? `${value.slice(0, limit - 1)}…` : value
}
</script>

<template>
  <Panel
    title="Connected operating model"
    note="A live projection of this deployment’s business areas and typed relationships."
    flush
  >
    <template #actions>
      <div class="model-counts">
        <RouterLink :to="{ name: 'library.connections' }" class="model-inventory-link">
          Connection inventory
        </RouterLink>
        <Chip>{{ areas.length }} areas</Chip>
        <Chip :tone="connectionsUnavailable ? 'warn' : 'kind'">
          {{ connectionsUnavailable ? 'Connections unavailable' : `${relationships.length} paths` }}
        </Chip>
      </div>
    </template>

    <Empty
      v-if="!areas.length"
      title="No operating model yet"
      hint="Published business areas will form the client’s landscape."
    />

    <div v-else-if="graphReady" class="model-graph">
      <svg
        class="model-graph__edges"
        :viewBox="`0 0 ${WIDTH} ${HEIGHT}`"
        role="img"
        aria-labelledby="model-graph-title model-graph-description"
      >
        <title id="model-graph-title">Connected banking operating model</title>
        <desc id="model-graph-description">
          Configured business areas connected by their active typed relationships.
        </desc>
        <defs>
          <marker
            id="model-arrow"
            viewBox="0 0 10 10"
            refX="8"
            refY="5"
            markerWidth="6"
            markerHeight="6"
            orient="auto-start-reverse"
          >
            <path d="M 0 0 L 10 5 L 0 10 z" />
          </marker>
        </defs>
        <g v-for="relationship in relationships" :key="`${relationship.source}-${relationship.target}`">
          <path
            v-if="relationship.sourcePoint && relationship.targetPoint"
            class="model-edge"
            :d="edgePath(relationship.sourcePoint, relationship.targetPoint)"
            marker-end="url(#model-arrow)"
          />
          <g v-if="relationship.sourcePoint && relationship.targetPoint" class="model-edge-label">
            <rect
              :x="labelPoint(relationship.sourcePoint, relationship.targetPoint).x - 67"
              :y="labelPoint(relationship.sourcePoint, relationship.targetPoint).y - 10"
              width="134"
              height="20"
              rx="5"
            />
            <text
              :x="labelPoint(relationship.sourcePoint, relationship.targetPoint).x"
              :y="labelPoint(relationship.sourcePoint, relationship.targetPoint).y + 3.5"
              text-anchor="middle"
            >
              {{ shortLabel(relationship.label, 22) }}
            </text>
          </g>
        </g>
      </svg>

      <RouterLink
        v-for="point in points"
        :key="point.name"
        :to="{ name: 'landscape.kind', params: { kind: point.name } }"
        class="model-node"
        :style="{ left: `${(point.x / WIDTH) * 100}%`, top: `${(point.y / HEIGHT) * 100}%` }"
      >
        <strong>{{ point.label }}</strong>
        <span>{{ point.objectCount }} {{ point.objectCount === 1 ? 'object' : 'objects' }}</span>
      </RouterLink>

      <ul class="sr-only">
        <li v-for="relationship in relationships" :key="`accessible-${relationship.source}-${relationship.target}`">
          {{ relationship.source }} {{ relationship.label }} {{ relationship.target }};
          {{ relationship.count }} configured {{ relationship.count === 1 ? 'connection' : 'connections' }}.
        </li>
      </ul>
    </div>

    <div
      v-if="areas.length"
      class="model-fallback"
      :class="{ 'model-fallback--primary': !graphReady }"
    >
      <div class="model-fallback__areas">
        <RouterLink
          v-for="area in areas"
          :key="area.name"
          :to="{ name: 'landscape.kind', params: { kind: area.name } }"
        >
          <strong>{{ area.label }}</strong>
          <span>{{ area.objectCount }} {{ area.objectCount === 1 ? 'object' : 'objects' }}</span>
        </RouterLink>
      </div>
      <p v-if="!relationships.length" class="model-fallback__empty">
        {{
          connectionsUnavailable
            ? 'Connection data could not be loaded. The configured business areas remain available.'
            : 'These areas do not have active object connections yet.'
        }}
      </p>
      <ul v-else class="model-fallback__relationships">
        <li v-for="relationship in relationships" :key="`fallback-${relationship.source}-${relationship.target}`">
          <strong>{{ relationship.source }}</strong>
          <span>{{ relationship.label }}</span>
          <strong>{{ relationship.target }}</strong>
        </li>
      </ul>
    </div>

    <footer v-if="areas.length" class="model-boundary">
      <span>Governed definitions and capabilities</span>
      <svg viewBox="0 0 28 12" aria-hidden="true"><path d="M1 6h24m-5-4 5 4-5 4" /></svg>
      <span>Operational records, events, and systems</span>
    </footer>
  </Panel>
</template>

<style scoped>
.model-counts { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }

.model-inventory-link {
  margin-right: 3px;
  color: var(--accent-strong);
  font-size: 10.5px;
  font-weight: 600;
  text-decoration: none;
}

.model-inventory-link:hover { text-decoration: underline; }

.model-graph {
  position: relative;
  aspect-ratio: 1000 / 410;
  overflow: hidden;
  background:
    linear-gradient(var(--rule) 1px, transparent 1px),
    linear-gradient(90deg, var(--rule) 1px, transparent 1px);
  background-size: 32px 32px;
  background-position: -1px -1px;
}

.model-graph__edges {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
}

.model-edge {
  fill: none;
  stroke: var(--rule-strong);
  stroke-width: 2;
}

#model-arrow path { fill: var(--rule-strong); }
.model-edge-label rect { fill: var(--surface); stroke: var(--rule); stroke-width: 1; }
.model-edge-label text { fill: var(--ink-soft); font-size: 10px; font-weight: 500; }

.model-node {
  position: absolute;
  z-index: 1;
  display: flex;
  width: min(176px, 20%);
  min-height: 62px;
  padding: 10px 12px;
  border: 1px solid var(--accent-soft);
  border-radius: var(--radius-lg);
  background: var(--surface);
  color: var(--ink);
  box-shadow: var(--shadow-sm);
  flex-direction: column;
  justify-content: center;
  transform: translate(-50%, -50%);
  text-align: center;
  text-decoration: none;
  transition: border-color var(--duration) var(--ease), box-shadow var(--duration) var(--ease), transform var(--duration) var(--ease);
}

.model-node:hover {
  border-color: var(--accent);
  box-shadow: var(--shadow);
  transform: translate(-50%, calc(-50% - 2px));
}
.model-node strong { overflow-wrap: anywhere; font-size: 12.5px; }
.model-node span { margin-top: 3px; color: var(--ink-faint); font-size: 10.5px; }

.model-fallback {
  display: none;
  padding: 18px 20px;
}
.model-fallback__areas {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
  gap: 8px;
}
.model-fallback__areas a {
  display: flex;
  min-width: 0;
  padding: 11px 12px;
  border: 1px solid var(--rule);
  border-radius: var(--radius);
  background: var(--surface-sunk);
  color: var(--ink);
  flex-direction: column;
  text-decoration: none;
}
.model-fallback__areas a:hover { border-color: var(--accent-soft); }
.model-fallback__areas strong { overflow-wrap: anywhere; font-size: 12px; }
.model-fallback__areas span { color: var(--ink-faint); font-size: 10.5px; }
.model-fallback__empty { margin-top: 14px; color: var(--ink-soft); font-size: 11.5px; }
.model-fallback__relationships { margin: 16px 0 0; padding: 0; list-style: none; }
.model-fallback__relationships li {
  display: grid;
  grid-template-columns: minmax(100px, 1fr) minmax(120px, 1.2fr) minmax(100px, 1fr);
  gap: 12px;
  padding: 8px 0;
  border-top: 1px solid var(--rule);
  font-size: 11.5px;
}
.model-fallback__relationships span { color: var(--ink-soft); text-align: center; }
.model-fallback__relationships strong:last-child { text-align: right; }

.model-boundary {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
  padding: 11px 16px;
  border-top: 1px solid var(--rule);
  background: var(--surface-sunk);
  color: var(--ink-soft);
  font-size: 10.5px;
  font-weight: 500;
  text-align: center;
}
.model-boundary svg { width: 28px; fill: none; stroke: var(--accent); stroke-linecap: round; stroke-linejoin: round; stroke-width: 1.5; }

@media (max-width: 680px) {
  .model-graph { display: none; }
  .model-fallback { display: block; }
  .model-fallback__relationships li { grid-template-columns: 1fr; gap: 2px; }
  .model-fallback__relationships span,
  .model-fallback__relationships strong:last-child { text-align: left; }
  .model-boundary { align-items: flex-start; flex-direction: column; }
  .model-boundary svg { transform: rotate(90deg); align-self: center; }
}

@media (min-width: 681px) {
  .model-fallback--primary { display: block; }
}

@media (prefers-reduced-motion: reduce) {
  .model-node { transition: none; }
  .model-node:hover { transform: translate(-50%, -50%); }
}
</style>
