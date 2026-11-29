<template>
  <div class="stack gap-5 min-w-0" data-testid="settings-diagnostics">
    <div class="border border-line rounded-surface bg-surface divide-line divide-y">
      <div v-for="tool in tools" :key="tool.key" class="px-3 row min-h-11 sm:px-4">
        <AButton type="text" block aria-haspopup="dialog" @click="panel = tool.key">
          <span class="row-between gap-2 w-full">
            <span>{{ tool.title }}</span>
            <span class="i-carbon-chevron-right text-ink-dim" aria-hidden="true" />
          </span>
        </AButton>
      </div>
    </div>
    <AppDialog v-if="activeTool" :open="visible" :title="activeTool.title" :width="680" drawer @cancel="closeTool" @closed="finishToolClose">
      <template v-if="panel === 'device'">
        <div class="text-sm stack gap-2">
          <p class="text-ink-dim m-0">
            {{ messages.settings.diagnostics.deviceDetail }}
          </p>
          <AList size="small" bordered>
            <AList.Item v-for="item in deviceDetails" :key="item.label">
              <span class="text-ink-dim">{{ item.label }}</span>
              <span class="font-mono ms-auto text-end max-w-[65%] break-all">{{ item.value }}</span>
            </AList.Item>
          </AList>
        </div>
      </template>
      <template v-else-if="panel === 'metrics'">
        <div class="stack gap-3 min-w-0">
          <div class="row-between flex-wrap gap-2">
            <span class="text-sm text-ink-dim">{{ messages.settings.metrics.detail }}</span>
            <AButton :loading="refreshing" :disabled="!metricsEnabled" @click="loadMetrics">
              {{ messages.settings.metrics.refresh }}
            </AButton>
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
          <AEmpty v-if="metrics && metrics.values.length === 0" :description="messages.settings.metrics.empty" />
          <AList v-else-if="metrics" size="small">
            <AList.Item v-for="series in metrics.values" :key="seriesKey(series.key)" :style="{ paddingInline: 0 }">
              <div class="row-between gap-3">
                <span class="text-sm font-mono min-w-0 truncate">{{ seriesKey(series.key) }}</span>
                <span class="text-base font-mono">{{ seriesValue(series.value) }}</span>
              </div>
            </AList.Item>
          </AList>
        </div>
      </template>
      <template v-else-if="panel === 'probes'">
        <SettingsFeedback :error="errors.probes" />
        <div class="stack gap-2">
          <p class="text-sm text-ink-dim m-0">
            {{ messages.settings.diagnostics.probesDetail }}
          </p>
          <div class="row gap-2 items-center">
            <AButton :loading="probing" @click="runProbes">
              {{ messages.settings.diagnostics.probes }}
            </AButton>
            <span v-if="probeReport" class="text-sm text-ink-dim">{{ probesSummary }}</span>
          </div>
          <ACheckbox
            v-if="probeReport"
            :checked="onlyProblems"
            @update:checked="(checked) => (onlyProblems = checked)"
          >
            {{ messages.settings.diagnostics.onlyProblems }}
          </ACheckbox>
          <ul v-if="probeReport" class="m-0 p-0 list-none flex flex-col gap-2">
            <li v-for="result in visibleProbes" :key="result.name" class="stack gap-1">
              <div class="row gap-2 items-center">
                <ATag :color="probeColor(result.status)">
                  {{ messages.settings.diagnostics.probeStatus(result.status) }}
                </ATag>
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
          <AButton :loading="loadingLogs" @click="loadLogs">
            {{ messages.settings.metrics.refresh }}
          </AButton>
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
            <AButton danger :loading="dismissing" :disabled="loadingCrashes" @click="confirmDismiss = true">
              {{ messages.settings.diagnostics.dismissCrashes }}
            </AButton>
            <AButton :loading="loadingCrashes" :disabled="dismissing" @click="showCrashes">
              {{ messages.settings.diagnostics.showCrashes }}
            </AButton>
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
            <ACheckbox
              :checked="exportAudit" :disabled="exporting"
              @update:checked="(checked) => (exportAudit = checked)"
            >
              {{ messages.settings.diagnostics.audit }}
            </ACheckbox>
            <span class="text-sm text-ink-dim">{{ messages.settings.diagnostics.auditDetail }}</span>
          </div>
          <div class="stack gap-1">
            <ACheckbox
              :checked="exportDebug" :disabled="exporting"
              @update:checked="(checked) => (exportDebug = checked)"
            >
              {{ messages.settings.diagnostics.debug }}
            </ACheckbox>
            <span class="text-sm text-ink-dim">{{ messages.settings.diagnostics.debugDetail }}</span>
          </div>
          <div v-if="exportDebug" class="row gap-2">
            <span class="text-base">{{ messages.settings.diagnostics.lines }}</span>
            <AInputNumber
              :value="exportLines"
              :min="1"
              :max="10000"
              :precision="0"
              :aria-label="messages.settings.diagnostics.lines"
              @update:value="(value) => (exportLines = typeof value === 'number' ? value : 1)"
            />
          </div>
          <div class="row gap-2">
            <AButton :loading="exporting" @click="exportDiagnostics">
              {{ messages.settings.diagnostics.export }}
            </AButton>
          </div>
          <div v-if="exported" class="stack gap-1">
            <span class="text-sm text-ink-dim font-mono">{{ exported.path }}</span>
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
      <template #footer="{ isDrawer }">
        <AButton v-if="!isDrawer" :disabled="dismissing" @click="confirmDismiss = false">
          {{ messages.settings.field.cancel }}
        </AButton>
        <AButton type="primary" danger :loading="dismissing" @click="dismissCrashes">
          {{ messages.settings.diagnostics.dismissCrashes }}
        </AButton>
      </template>
    </AppDialog>
  </div>
</template>

<script setup lang="ts">
import type { DiagnosticPanel } from './use-diagnostics'
import { Button as AButton, Checkbox as ACheckbox, Empty as AEmpty, InputNumber as AInputNumber, List as AList, Tag as ATag } from 'ant-design-vue'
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
const { errors, metrics, metricsAt, refreshing, metricsEnabled, loadMetrics, startup, seriesKey, seriesValue, exportAudit, exportDebug, exportLines, exporting, exported, exportDiagnostics, confirmDismiss, crashesDismissed, dismissing, crashes, loadingCrashes, dismissCrashes, showCrashes, probeReport, probing, onlyProblems, probesSummary, visibleProbes, probeColor, runProbes, logLines, logAsked, loadingLogs, loadLogs } = useDiagnostics(panel, visible)
watch(() => props.active, (active) => {
  if (!active)
    confirmDismiss.value = false
})
const deviceDetails = computed(() => {
  const nav = navigator
  const screen = window.screen
  return [
    { label: 'User agent', value: nav.userAgent },
    { label: 'Platform', value: nav.platform || '—' },
    { label: 'Language', value: nav.language || '—' },
    { label: 'Viewport', value: `${window.innerWidth} × ${window.innerHeight}` },
    { label: 'Screen', value: `${screen.width} × ${screen.height} @ ${window.devicePixelRatio}x` },
    {
      label: 'Touch points',
      value: String(nav.maxTouchPoints)
    },
    {
      label: 'Tauri runtime',
      value: '__TAURI_INTERNALS__' in window
        ? 'yes'
        : 'no'
    },
    {
      label: 'Online',
      value: navigator.onLine ? 'yes' : 'no'
    }
  ]
})
const confirmVisible = useDialogVisibility(confirmDismiss, 60, () => {
  if (!dismissing.value && !loadingCrashes.value)
    confirmDismiss.value = false
})
</script>
