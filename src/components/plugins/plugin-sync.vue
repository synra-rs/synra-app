<template>
  <button v-if="!triggerless" ref="trigger" type="button" class="synra-button" :aria-busy="busy" :disabled="operations.busy.has(plugin.pluginId)" @click="show">
    {{ messages.plugins.syncAction }}
  </button>
  <AppDialog
    v-slot="{ isDrawer }"
    :open="visible"
    :over-drawer="!!parentLayer"
    :title="messages.plugins.sync.title(plugin.title)"
    closable
    mask-closable
    keyboard
    @cancel="close"
    @closed="finishClose"
  >
    <div class="stack gap-4 min-w-0">
      <p v-if="busy" role="status" class="text-base text-ink-dim m-0">
        {{ sending ? messages.plugins.syncing : messages.plugins.sync.planning }}
      </p>
      <ErrorNotice v-if="error" :code="error.code" :actions="error.actions" @retry="readPlan" />
      <p v-if="stale" class="text-base text-ink-dim m-0">
        {{ messages.plugins.sync.stale }}
      </p>
      <ul v-if="plan?.targets.length" class="synra-list synra-list--flush" data-sync-targets>
        <li v-for="target in plan.targets" :key="target.deviceId" class="synra-row stack gap-1 min-w-0">
          <div class="text-base row-between flex-wrap gap-2 min-w-0">
            <label v-if="target.online && target.needsArtifact" class="row gap-2 min-h-11 min-w-0">
              <input type="checkbox" :checked="selectedIds.includes(target.deviceId)" :disabled="busy || stale || !!report" @change="event => selectTarget(target.deviceId, (event.target as HTMLInputElement).checked)">
              <span class="min-w-0 break-words">{{ target.displayName || target.deviceId }}</span>
            </label>
            <span v-else class="min-w-0 break-all">{{ target.displayName || target.deviceId }}</span>
            <span class="text-sm text-ink-dim">{{ target.online ? messages.plugins.sync.online : messages.plugins.sync.offline }}</span>
          </div>
          <p class="text-sm text-ink-dim m-0 break-all">
            <template v-if="report && selectedIds.includes(target.deviceId)">
              {{ report.failures?.some(failure => failure.deviceId === target.deviceId) ? messages.plugins.sync.targetFailed : messages.plugins.sync.targetDone }}
            </template>
            <template v-else-if="!target.online">
              {{ messages.plugins.sync.unknown }}
            </template>
            <template v-else>
              {{ target.needsArtifact ? messages.plugins.sync.needed : messages.plugins.sync.current }}
              <span v-if="target.version" class="block">{{ messages.plugins.version }} {{ target.version }}</span>
              <span v-if="target.setup && target.setup !== 'enabled'" class="block">
                {{ messages.plugins.sync[target.setup] }}
              </span>
            </template>
          </p>
        </li>
      </ul>
      <p v-if="plan && !plan.targets.length" class="text-base text-ink-dim m-0">
        {{ messages.plugins.sync.noDevices }}
      </p>
      <p v-else-if="plan && plan.targets.every(target => target.online && !target.needsArtifact)" class="text-base text-ink-dim m-0">
        {{ messages.plugins.syncNothing }}
      </p>
      <p v-else-if="plan && !plan.targets.some(target => target.needsArtifact && target.online) && !report" class="text-base text-ink-dim m-0">
        {{ messages.plugins.sync.noneOnline }}
      </p>
      <RouterLink v-if="router && plan && !eligibleTargets.length && (!plan.targets.length || plan.targets.some(target => !target.online))" class="self-start" to="/devices">
        {{ messages.devices.showDevices }}
      </RouterLink>
      <div v-if="report" class="stack gap-2" role="status" data-sync-report>
        <p class="text-base m-0">
          {{ messages.plugins.syncDone(report.updated, report.unchanged, report.failures?.length ?? 0) }}
        </p>
        <ul v-if="report.failures?.length" class="m-0 p-0 list-none stack gap-3">
          <li v-for="failure in report.failures" :key="failure.deviceId" class="stack gap-1 min-w-0">
            <span class="text-base break-all">{{ deviceName(failure.deviceId) }}</span>
            <ErrorNotice :code="failureOf(failure.error).code" />
            <DetailsButton :title="messages.plugins.sync.failureDetails" :priority="55">
              <p class="font-mono m-0 break-all">
                {{ failure.deviceId }}
              </p>
              <pre class="m-0 whitespace-pre-wrap break-all">{{ detailOf(failure.error) }}</pre>
            </DetailsButton>
          </li>
        </ul>
      </div>
      <div class="row flex-wrap gap-2 justify-end">
        <button v-if="!isDrawer" ref="closeButton" type="button" class="synra-button" @click="close">
          {{ messages.plugins.sync.close }}
        </button>
        <button ref="refreshButton" type="button" class="synra-button" :disabled="operations.busy.has(plugin.pluginId)" @click="readPlan">
          {{ messages.plugins.sync.refresh }}
        </button>
        <button v-if="plan && !report" type="button" data-variant="primary" class="synra-button" :aria-busy="sending" :disabled="(!canSend || operations.busy.has(plugin.pluginId)) || (sending)" @click="send">
          {{ selectedTargets.length ? messages.plugins.sync.sendTo(selectedTargets.length) : messages.plugins.sync.start }}
        </button>
      </div>
    </div>
  </AppDialog>
</template>

<script setup lang="ts">
import type { PluginSnapshot, SyncPlanDto, SyncReport } from '@synra/protocol'
import type { Failure } from '../../features/plugins/actions'
import type { usePluginOperations } from '../../features/plugins/operations'
import { computed, inject, nextTick, onMounted, onScopeDispose, ref, watch } from 'vue'
import { routerKey, RouterLink } from 'vue-router'
import { kernel } from '../../app/kernel'
import { useAnimatedDialog } from '../../composables/use-animated-dialog'
import { planSync, runSync } from '../../features/plugins/actions'
import { messages } from '../../messages'
import AppDialog from '../AppDialog.vue'
import DetailsButton from '../DetailsButton.vue'
import ErrorNotice from '../ErrorNotice.vue'

const props = defineProps<{ plugin: PluginSnapshot, operations: ReturnType<typeof usePluginOperations>, triggerless?: boolean, parentLayer?: symbol, deviceId?: string }>()
const emit = defineEmits<{ closed: [] }>()
const router = inject(routerKey, null)
const opened = ref(false)
const { visible, close, finishClose } = useAnimatedDialog(50, release, {
  requested: opened,
  layer: { parent: props.parentLayer }
})
const plan = ref<SyncPlanDto>()
const selectedIds = ref<string[]>([])
const report = ref<SyncReport>()
const error = ref<Failure>()
const stale = ref(false)
const trigger = ref<HTMLButtonElement>()
const closeButton = ref<HTMLButtonElement>()
const refreshButton = ref<HTMLButtonElement>()
const sending = computed(() => props.operations.busy.get(props.plugin.pluginId) === 'syncRun')
const busy = computed(() => sending.value || props.operations.busy.get(props.plugin.pluginId) === 'syncPlan')
const eligibleTargets = computed(() => plan.value?.targets.filter(target => target.needsArtifact && target.online) ?? [])
const selectedTargets = computed(() => eligibleTargets.value.filter(target => selectedIds.value.includes(target.deviceId)))
const canSend = computed(() => !stale.value && selectedTargets.value.length > 0)
let revision = 0
let alive = true

watch(() => [props.plugin.pluginId, props.plugin.version], () => {
  revision++
  plan.value = undefined
  selectedIds.value = []
  report.value = undefined
  error.value = undefined
  stale.value = opened.value
})
onScopeDispose(() => {
  alive = false
  revision++
})

async function show(): Promise<void> {
  if (opened.value || (props.operations.busy.has(props.plugin.pluginId) && !busy.value))
    return
  opened.value = true
  await nextTick()
  closeButton.value?.focus()
  if (!report.value && !error.value)
    await readPlan()
}

async function release(): Promise<void> {
  opened.value = false
  await nextTick()
  trigger.value?.focus()
  emit('closed')
}

async function readPlan(): Promise<void> {
  if (!opened.value || props.operations.busy.has(props.plugin.pluginId))
    return
  const current = ++revision
  error.value = undefined
  const outcome = await props.operations.run(props.plugin.pluginId, 'syncPlan', () => planSync(kernel, props.plugin.pluginId, props.deviceId))
  if (!alive || current !== revision || !outcome)
    return
  if (outcome.ok) {
    plan.value = props.deviceId === undefined
      ? outcome.value
      : {
          ...outcome.value,
          targets: outcome.value.targets.filter(target => target.deviceId === props.deviceId)
        }
    selectedIds.value = eligibleTargets.value.filter(target => selectedIds.value.includes(target.deviceId)).map(target => target.deviceId)
    if (!selectedIds.value.length && eligibleTargets.value.length === 1)
      selectedIds.value = [eligibleTargets.value[0]!.deviceId]
    report.value = undefined
    stale.value = false
  }
  else {
    error.value = outcome.failure
    stale.value = true
  }
}

function selectTarget(id: string, checked: boolean): void {
  if (checked && !selectedIds.value.includes(id))
    selectedIds.value.push(id)
  else if (!checked)
    selectedIds.value = selectedIds.value.filter(selected => selected !== id)
}

async function send(): Promise<void> {
  const chosen = plan.value
  if (!chosen || !canSend.value || report.value || props.operations.busy.has(props.plugin.pluginId))
    return
  const current = ++revision
  error.value = undefined
  const selectedPlan = { ...chosen, targets: selectedTargets.value }
  const outcome = await props.operations.run(props.plugin.pluginId, 'syncRun', () => runSync(kernel, selectedPlan))
  if (!alive || current !== revision || !outcome)
    return
  if (outcome.ok) {
    report.value = outcome.value
  }
  else {
    error.value = outcome.failure
    stale.value = true
  }
  await nextTick()
  if (visible.value)
    (closeButton.value ?? refreshButton.value)?.focus()
}

function deviceName(id: string): string {
  return plan.value?.targets.find(target => target.deviceId === id)?.displayName || id
}

function failureOf(value: unknown): Failure {
  const record = value !== null && typeof value === 'object'
    ? value as Record<string, unknown>
    : {}
  return {
    code: typeof record.code === 'string'
      ? record.code
      : 'unknown',
    message: typeof record.message === 'string'
      ? record.message
      : 'error.unknown'
  }
}

function detailOf(value: unknown): string {
  return typeof value === 'string'
    ? value
    : JSON.stringify(value, null, 2) ?? ''
}

onMounted(() => {
  if (props.deviceId)
    void show()
})

defineExpose({ show })
</script>
