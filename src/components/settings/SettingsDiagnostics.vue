<template>
  <div class="stack gap-5 min-w-0" data-testid="settings-diagnostics">
    <ul class="synra-list synra-list--flush">
      <li v-for="tool in tools" :key="tool.key" class="synra-row">
        <button type="button" data-variant="quiet" class="synra-button w-full" aria-haspopup="dialog" @click="panel = tool.key">
          <span class="row-between gap-2 w-full">
            <span>{{ tool.title }}</span>
            <span class="i-carbon-chevron-right text-ink-dim" aria-hidden="true" />
          </span>
        </button>
      </li>
    </ul>
    <AppDialog v-if="activeTool" :open="visible" :title="activeTool.title" :width="680" drawer @cancel="closeTool" @closed="finishToolClose">
      <template v-if="panel === 'device'">
        <div class="text-sm stack gap-2">
          <p class="text-ink-dim m-0">
            {{ messages.settings.diagnostics.deviceDetail }}
          </p>
          <dl class="synra-list synra-list--flush">
            <div v-for="item in deviceDetails" :key="item.label" class="synra-row gap-2 grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
              <dt class="text-ink-dim break-words">
                {{ item.label }}
              </dt>
              <dd class="font-mono m-0 text-end break-all">
                {{ item.value }}
              </dd>
            </div>
          </dl>
        </div>
      </template>
      <template v-else-if="panel === 'metrics'">
        <div class="stack gap-3 min-w-0">
          <div class="row-between flex-wrap gap-2">
            <span class="text-sm text-ink-dim">{{ messages.settings.metrics.detail }}</span>
            <button type="button" class="synra-button" :aria-busy="refreshing" :disabled="(!metricsEnabled) || (refreshing)" @click="loadMetrics">
              {{ messages.settings.metrics.refresh }}
            </button>
          </div>
          <SettingsFeedback :error="errors.metrics" />
          <p v-if="metricsAt" class="text-sm text-ink-dim m-0" role="status">
            {{ messages.settings.metrics.updated(formatDateTime(metricsAt)) }} · {{ metricsEnabled && !errors.metrics ? messages.settings.metrics.live : messages.settings.metrics.paused }}
          </p>
          <p v-if="metrics && metrics.overflowedTotal > 0" class="text-sm text-ink-dim m-0">
            {{ messages.settings.metrics.overflow(metrics.overflowedTotal, metrics.maxSeriesPerMetric) }}
          </p>
          <div v-if="startup" class="text-sm row flex-wrap gap-2 items-baseline">
            <span class="text-ink-dim">{{ messages.settings.metrics.startup }}</span>
            <span class="font-mono">{{ startup.ms.toFixed(0) }} ms</span>
            <span :class="startup.within ? 'text-ink-dim' : 'text-error'">
              {{ startup.within ? messages.settings.metrics.startupWithin : messages.settings.metrics.startupOver }}
            </span>
          </div>
          <p v-if="metrics && metrics.values.length === 0" class="synra-empty m-0" role="status">
            {{ messages.settings.metrics.empty }}
          </p>
          <dl v-else-if="metrics" class="synra-list synra-list--flush">
            <div v-for="series in metrics.values" :key="seriesKey(series.key)" class="synra-row row-between flex-wrap gap-2">
              <dt class="text-sm font-mono min-w-0 break-all">
                {{ seriesKey(series.key) }}
              </dt>
              <dd class="text-base font-mono m-0">
                {{ seriesValue(series.value) }}
              </dd>
            </div>
          </dl>
        </div>
      </template>
      <template v-else-if="panel === 'probes'">
        <SettingsFeedback :error="errors.probes" />
        <div class="stack gap-2">
          <p class="text-sm text-ink-dim m-0">
            {{ messages.settings.diagnostics.probesDetail }}
          </p>
          <div class="row flex-wrap gap-2 items-center">
            <button type="button" class="synra-button" :aria-busy="probing" :disabled="probing" @click="runProbes">
              {{ messages.settings.diagnostics.probes }}
            </button>
            <span v-if="probeReport" class="text-sm text-ink-dim">{{ probesSummary }}</span>
          </div>
          <label v-if="probeReport" class="row gap-2 min-h-11 items-center">
            <input v-model="onlyProblems" type="checkbox">
            {{ messages.settings.diagnostics.onlyProblems }}
          </label>
          <ul v-if="probeReport" class="m-0 p-0 list-none flex flex-col gap-2">
            <li v-for="result in visibleProbes" :key="result.name" class="stack gap-1">
              <div class="row gap-2 items-center">
                <span class="synra-pill" :data-tone="probeTone(result.status)">
                  {{ messages.settings.diagnostics.probeStatus(result.status) }}
                </span>
                <span class="text-sm font-mono">{{ result.name }}</span>
              </div>
              <span class="text-sm text-ink-dim">{{ result.detail }}</span>
              <span v-if="result.suggestion" class="text-sm">{{ result.suggestion }}</span>
            </li>
          </ul>
        </div>
      </template>
      <template v-else-if="panel === 'logs'">
        <div class="stack gap-3">
          <button type="button" class="synra-button self-start" :aria-busy="loadingLogs" :disabled="loadingLogs" @click="loadLogs">
            {{ messages.settings.metrics.refresh }}
          </button>
          <SettingsFeedback :error="errors.logs" />
          <pre v-if="logLines.length" class="text-sm font-mono m-0 max-h-64 whitespace-pre-wrap break-all overflow-auto">{{ logLines.join('\n') }}</pre>
          <p v-else-if="logAsked" class="text-sm text-ink-dim m-0">
            {{ messages.settings.diagnostics.logsEmpty }}
          </p>
        </div>
      </template>
      <template v-else-if="panel === 'crashes'">
        <SettingsFeedback :error="errors.crashes" />
        <div class="stack gap-2">
          <p class="text-sm text-ink-dim m-0">
            {{ messages.settings.diagnostics.dismissDetail }}
          </p>
          <div class="row gap-2 items-center">
            <button type="button" data-variant="danger" class="synra-button" :aria-busy="dismissing" :disabled="(loadingCrashes) || (dismissing)" @click="confirmDismiss = true">
              {{ messages.settings.diagnostics.dismissCrashes }}
            </button>
            <button type="button" class="synra-button" :aria-busy="loadingCrashes" :disabled="(dismissing) || (loadingCrashes)" @click="showCrashes">
              {{ messages.settings.diagnostics.showCrashes }}
            </button>
            <span v-if="crashesDismissed" class="text-sm text-ink-dim">
              {{ messages.settings.diagnostics.dismissed }}
            </span>
          </div>
          <ul v-if="crashes" class="m-0 p-0 stack gap-2">
            <li v-if="crashes.length === 0" class="text-sm text-ink-dim">
              {{ messages.settings.diagnostics.crashesEmpty }}
            </li>
            <li
              v-for="report in crashes"
              :key="`${report.atMs}-${report.location ?? ''}`"
              class="text-sm stack gap-1"
            >
              <span class="text-ink-dim font-mono">
                {{ formatDateTime(report.atMs) }} · {{ report.version }}
              </span>
              <span>{{ report.message ?? messages.settings.diagnostics.crashNoMessage }}</span>
              <span v-if="report.location" class="text-ink-dim font-mono">{{ report.location }}</span>
            </li>
          </ul>
        </div>
      </template>
      <template v-else-if="panel === 'export'">
        <div class="stack gap-3">
          <p class="text-sm text-ink-dim m-0">
            {{ messages.settings.diagnostics.detail }}
          </p>
          <SettingsFeedback :error="errors.export" />
          <div class="stack gap-1">
            <label class="row gap-2 min-h-11 items-center">
              <input v-model="exportAudit" type="checkbox" :disabled="exporting" aria-describedby="diagnostics-audit-detail">
              {{ messages.settings.diagnostics.audit }}
            </label>
            <span id="diagnostics-audit-detail" class="text-sm text-ink-dim">{{ messages.settings.diagnostics.auditDetail }}</span>
          </div>
          <div class="stack gap-1">
            <label class="row gap-2 min-h-11 items-center">
              <input v-model="exportDebug" type="checkbox" :disabled="exporting" aria-describedby="diagnostics-debug-detail">
              {{ messages.settings.diagnostics.debug }}
            </label>
            <span id="diagnostics-debug-detail" class="text-sm text-ink-dim">{{ messages.settings.diagnostics.debugDetail }}</span>
          </div>
          <div v-if="exportDebug" class="row flex-wrap gap-2">
            <label for="diagnostics-lines" class="text-base">{{ messages.settings.diagnostics.lines }}</label>
            <input id="diagnostics-lines" class="synra-input max-w-28" type="number" :value="exportLines" :disabled="exporting" min="1" max="10000" step="1" @change="changeExportLines">
          </div>
          <div class="row gap-2">
            <button type="button" class="synra-button" :aria-busy="exporting" :disabled="exporting" @click="exportDiagnostics">
              {{ messages.settings.diagnostics.export }}
            </button>
          </div>
          <div v-if="exported" class="synra-feedback stack gap-1" data-tone="success" role="status">
            <span class="text-sm text-ink-dim font-mono break-all">{{ exported.path }}</span>
            <span class="text-sm">{{ messages.settings.diagnostics.included(exported.included.join(', ')) }}</span>
            <span v-if="exported.excluded.length > 0" class="text-sm text-ink-dim">
              {{ messages.settings.diagnostics.excluded(exported.excluded.join('; ')) }}
            </span>
          </div>
        </div>
      </template>
    </AppDialog>
    <AppDialog :open="confirmVisible" :title="messages.settings.diagnostics.dismissCrashes" :closable="!dismissing" :mask-closable="!dismissing" :keyboard="!dismissing" @cancel="confirmDismiss = false">
      <p>{{ messages.settings.diagnostics.dismissDetail }}</p>
      <SettingsFeedback :error="errors.crashes" />
      <template #footer>
        <button type="button" class="synra-button" :disabled="dismissing" @click="confirmDismiss = false">
          {{ messages.settings.field.cancel }}
        </button>
        <button type="button" data-variant="danger" class="synra-button" :aria-busy="dismissing" :disabled="dismissing" @click="dismissCrashes">
          {{ messages.settings.diagnostics.dismissCrashes }}
        </button>
      </template>
    </AppDialog>
  </div>
</template>

<script setup lang="ts">
import type { DiagnosticPanel } from './use-diagnostics'
import { computed, ref, watch } from 'vue'
import { useAnimatedDialog } from '../../composables/use-animated-dialog'
import { messages } from '../../messages'
import { useDialogVisibility } from '../../stores/dialogs'
import { formatDateTime } from '../../utils/locale-format'
import AppDialog from '../AppDialog.vue'
import SettingsFeedback from './SettingsFeedback.vue'
import { useDiagnostics } from './use-diagnostics'

const props = defineProps<{ active: boolean }>()
const panel = ref<DiagnosticPanel>()
const tools = computed<readonly { key: DiagnosticPanel, title: string }[]>(() => [
  { key: 'device', title: messages.settings.diagnostics.deviceTitle },
  { key: 'metrics', title: messages.settings.metrics.title },
  { key: 'probes', title: messages.settings.diagnostics.probesTitle },
  { key: 'logs', title: messages.settings.diagnostics.logs },
  { key: 'crashes', title: messages.settings.diagnostics.crashesTitle },
  { key: 'export', title: messages.settings.diagnostics.export }
])
const activeTool = computed(() => tools.value.find(tool => tool.key === panel.value))
const { visible, close: closeTool, finishClose: finishToolClose } = useAnimatedDialog(20, () => {
  panel.value = undefined
}, {
  requested: computed(() => props.active && panel.value !== undefined)
})
const { errors, metrics, metricsAt, refreshing, metricsEnabled, loadMetrics, startup, seriesKey, seriesValue, exportAudit, exportDebug, exportLines, exporting, exported, exportDiagnostics, confirmDismiss, crashesDismissed, dismissing, crashes, loadingCrashes, dismissCrashes, showCrashes, probeReport, probing, onlyProblems, probesSummary, visibleProbes, probeTone, runProbes, logLines, logAsked, loadingLogs, loadLogs } = useDiagnostics(panel, visible)
watch(() => props.active, (active) => {
  if (!active)
    confirmDismiss.value = false
})
function changeExportLines(event: Event): void {
  const control = event.target as HTMLInputElement
  exportLines.value = Math.max(1, Math.min(10_000, Math.trunc(control.valueAsNumber || 1)))
  control.value = String(exportLines.value)
}
const deviceDetails = computed(() => {
  const nav = navigator
  const screen = window.screen
  return [
    { label: messages.settings.diagnostics.deviceLabels.userAgent, value: nav.userAgent },
    { label: messages.settings.diagnostics.deviceLabels.platform, value: nav.platform || '—' },
    { label: messages.settings.diagnostics.deviceLabels.language, value: nav.language || '—' },
    { label: messages.settings.diagnostics.deviceLabels.viewport, value: `${window.innerWidth} × ${window.innerHeight}` },
    { label: messages.settings.diagnostics.deviceLabels.screen, value: `${screen.width} × ${screen.height} @ ${window.devicePixelRatio}x` },
    {
      label: messages.settings.diagnostics.deviceLabels.touchPoints,
      value: String(nav.maxTouchPoints)
    },
    {
      label: messages.settings.diagnostics.deviceLabels.tauri,
      value: '__TAURI_INTERNALS__' in window
        ? messages.settings.diagnostics.deviceLabels.yes
        : messages.settings.diagnostics.deviceLabels.no
    },
    {
      label: messages.settings.diagnostics.deviceLabels.online,
      value: navigator.onLine ? messages.settings.diagnostics.deviceLabels.yes : messages.settings.diagnostics.deviceLabels.no
    }
  ]
})
const confirmVisible = useDialogVisibility(confirmDismiss, 60, () => {
  if (!dismissing.value && !loadingCrashes.value)
    confirmDismiss.value = false
})
</script>
