<style scoped>
.scan-progress {
  inline-size: min(100%, 18rem);
  block-size: 0.5rem;
  accent-color: var(--synra-primary);
}
</style>

<template>
  <section class="pb-6 max-w-[48rem] min-w-0" data-page-width="narrow-workspace">
    <div class="stack gap-4 sm:gap-6">
      <PageHeader ref="pageHeader" :title="messages.devices.title" tabindex="-1">
        <button v-if="scanState" type="button" class="synra-button" :aria-busy="cancellingScan" :disabled="cancellingScan" @click="cancelScan">
          {{ messages.devices.cancelScan }}
        </button>
        <button v-else type="button" data-variant="primary" class="synra-button" :aria-busy="startingScan" :disabled="(scanning) || (startingScan)" @click="scan">
          <span class="i-carbon-radar" aria-hidden="true" />
          {{ startingScan ? messages.devices.scanning : messages.devices.scan }}
        </button>
      </PageHeader>

      <div v-if="snapshotError" class="stack gap-2">
        <ErrorNotice :code="snapshotError.code" :params="snapshotError.params" :actions="snapshotError.actions?.filter(action => action.kind !== 'retry')" />
        <p v-if="devices.cards.length" class="text-sm text-ink-dim m-0">
          {{ messages.devices.knownOnly }}
        </p>
        <div>
          <button type="button" class="synra-button" :aria-busy="refreshing" :disabled="refreshing" @click="refresh()">
            {{ messages.devices.refresh }}
          </button>
        </div>
      </div>
      <p v-if="notice" class="text-base m-0" role="status">
        {{ notice }}
      </p>
      <div v-if="missingTarget" class="stack gap-2 items-start" data-testid="missing-device">
        <p class="text-base m-0" role="status">
          {{ messages.devices.missingTarget }}
        </p>
        <button type="button" class="synra-button" @click="dismissMissingTarget">
          {{ messages.devices.showDevices }}
        </button>
      </div>

      <div v-if="scanning || scanReport || scanError" class="synra-feedback stack gap-2" aria-live="polite">
        <div v-if="scanError" class="stack gap-2">
          <ErrorNotice :code="scanError.code" :params="scanError.params" :actions="scanError.actions?.filter(action => action.kind !== 'retry')" />
          <p v-if="devices.cards.length" class="text-sm text-ink-dim m-0">
            {{ messages.devices.scanFailedKnown }}
          </p>
          <div v-if="scanError.retryable">
            <button type="button" class="synra-button" :disabled="cancellingScan || (!failedCancelId && scanning)" @click="retryScan">
              {{ messages.actions.retry }}
            </button>
          </div>
        </div>
        <p v-else class="text-base m-0 row flex-wrap gap-2">
          <span v-if="scanning" class="i-carbon-circle-dash animate-spin" aria-hidden="true" />
          <span>{{ scanReport === 'finished' && !scanning && !nearby.length ? messages.devices.scanEmpty : scanSummary }}</span>
          <span v-if="scanState">{{ messages.devices.scanProgress }} {{ scanState.found }}</span>
        </p>
        <progress v-if="scanState && scanState.totalMs > 0 && !scanError" class="scan-progress" :aria-label="messages.devices.scanning" :value="scanState.elapsedMs" :max="scanState.totalMs" />
        <DetailsButton v-if="scanState" :title="messages.devices.scanDetails">
          <dl class="m-0 py-2 gap-2 grid grid-cols-[auto_minmax(0,1fr)]">
            <dt>{{ messages.devices.scanId }}</dt><dd class="font-mono m-0 break-all">
              {{ scanState.scanId }}
            </dd>
            <dt>{{ messages.devices.scanElapsed }}</dt><dd class="m-0">
              {{ scanState.elapsedMs }} ms
            </dd>
            <dt>{{ messages.devices.scanTotal }}</dt><dd class="m-0">
              {{ scanState.totalMs }} ms
            </dd>
          </dl>
        </DetailsButton>
        <RouterLink v-if="!scanning && (scanError || (scanReport === 'finished' && !nearby.length))" class="self-start" :to="{ path: '/settings', query: { category: 'diagnostics' } }">
          {{ messages.devices.diagnostics }}
        </RouterLink>
      </div>

      <p v-if="refreshing && !ready && !devices.cards.length" class="text-base text-ink-dim m-0" role="status">
        {{ messages.devices.loading }}
      </p>
      <div v-else-if="ready && !snapshotError && !devices.cards.length && !scanning && !scanReport && !scanError" class="synra-empty" role="status">
        <span class="i-carbon-devices text-2xl text-ink-dim" aria-hidden="true" />
        <p class="m-0">
          {{ messages.devices.empty }}
        </p>
      </div>

      <section v-for="group in groups" :key="group.id" class="stack gap-2 min-w-0" :aria-labelledby="`device-group-${group.id}`">
        <h2 :id="`device-group-${group.id}`" class="text-base font-semibold m-0 row gap-2" tabindex="-1">
          {{ group.label }}
          <span class="text-sm text-ink-dim font-normal">{{ group.cards.length }}</span>
        </h2>
        <ul class="synra-list border border-line rounded-surface bg-surface">
          <DeviceRow v-for="card in group.cards" :key="card.deviceId" :card="card" :target="card.deviceId === targetId" @dismiss-target="clearTarget" @pair="startPair" @forget="askForget" />
        </ul>
      </section>
    </div>

    <AppDialog v-if="forgetTarget" :open="forgetVisible" :title="forgetTarget.blocked ? messages.devices.unblockTitle(forgetTarget.displayName) : messages.devices.forgetTitle(forgetTarget.displayName)" :closable="false" :mask-closable="!forgetting" :keyboard="!forgetting" @cancel="closeForget" @closed="finishForgetClose">
      <div class="stack gap-4">
        <p class="text-base m-0">
          {{ forgetTarget.blocked ? messages.devices.unblockHelp : messages.devices.forgetHelp }}
        </p>
        <p class="text-sm text-ink-dim font-mono m-0 break-all">
          {{ forgetTarget.deviceId }}
        </p>
        <ErrorNotice v-if="forgetError" :code="forgetError.code" :params="forgetError.params" :actions="forgetError.actions?.filter(action => action.kind !== 'retry')" />
        <div class="row flex-wrap gap-2 justify-end">
          <button ref="keepButton" type="button" class="synra-button" :disabled="forgetting" @click="closeForget">
            {{ messages.devices.forgetCancel }}
          </button>
          <button type="button" data-variant="danger" class="synra-button" :aria-busy="forgetting" :disabled="forgetting || !(devices.get(forgetTarget.deviceId)?.paired || devices.get(forgetTarget.deviceId)?.blocked)" @click="forget">
            {{ forgetTarget.blocked ? messages.devices.unblock : messages.devices.forget }}
          </button>
        </div>
      </div>
    </AppDialog>
  </section>
</template>

<script setup lang="ts">
import type { DeviceCard, IpcError } from '@synra/protocol'
import { computed, nextTick, onScopeDispose, ref } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import { kernel } from '../app/kernel'
import AppDialog from '../components/AppDialog.vue'
import DetailsButton from '../components/DetailsButton.vue'
import DeviceRow from '../components/devices/device-row.vue'
import ErrorNotice from '../components/ErrorNotice.vue'
import PageHeader from '../components/PageHeader.vue'
import { useAnimatedDialog } from '../composables/use-animated-dialog'
import { useDeviceDiscovery } from '../composables/use-device-discovery'
import { messages } from '../messages'
import { useDevicesStore } from '../stores/devices'
import { usePairingStore } from '../stores/pairing'

const devices = useDevicesStore()
const route = useRoute()
const router = useRouter()
const targetId = computed(() => typeof route.query.device === 'string'
  ? route.query.device
  : '')
const pairing = usePairingStore()
const startPair = pairing.start
const unpaired = computed(() => devices.cards.filter(card => !card.paired && !card.blocked))
const nearby = computed(() => unpaired.value.filter(card => card.online))
const previouslySeen = computed(() => unpaired.value.filter(card => !card.online))
const blocked = computed(() => devices.cards.filter(card => card.blocked))
const groups = computed(() => [
  { id: 'paired', label: messages.devices.paired, cards: devices.paired },
  { id: 'nearby', label: messages.devices.nearby, cards: nearby.value },
  { id: 'previous', label: messages.devices.previouslySeen, cards: previouslySeen.value },
  { id: 'blocked', label: messages.devices.blockedDevices, cards: blocked.value }
].filter(group => group.cards.length))
function clearTarget() {
  const { device: _device, ...query } = route.query
  return router.replace({ path: route.path, query, hash: route.hash })
}

let disposed = false
const { snapshotError, refreshing, ready, refresh, startingScan, cancellingScan, scanState, scanning, scanReport, scanError, failedCancelId, scanSummary, scan, cancelScan, retryScan } = useDeviceDiscovery()
const missingTarget = computed(() => ready.value && !snapshotError.value && !refreshing.value && !scanning.value && !!targetId.value && !devices.get(targetId.value))
const forgetTarget = ref<DeviceCard>()
const forgetError = ref<IpcError>()
const forgetting = ref(false)
const { visible: forgetVisible, close: closeForget, leave: leaveForget, finishClose: finishForgetClose } = useAnimatedDialog(60, releaseForget, {
  requested: computed(() => !!forgetTarget.value),
  canClose: () => !forgetting.value
})
const notice = ref('')
const keepButton = ref<HTMLButtonElement>()
const pageHeader = ref<InstanceType<typeof PageHeader>>()
async function dismissMissingTarget(): Promise<void> {
  await clearTarget()
  await nextTick()
  pageHeader.value?.$el.focus()
}
let forgetTrigger: HTMLElement | null = null
async function askForget(card: DeviceCard): Promise<void> {
  if (forgetting.value || !(devices.get(card.deviceId)?.paired || devices.get(card.deviceId)?.blocked))
    return
  forgetTrigger = document.activeElement instanceof HTMLElement
    ? document.activeElement
    : null
  forgetTarget.value = card
  forgetError.value = undefined
  await nextTick()
  if (!disposed)
    keepButton.value?.focus()
}
async function releaseForget(): Promise<void> {
  forgetTarget.value = undefined
  forgetError.value = undefined
  await nextTick()
  if (!disposed) {
    if (forgetTrigger?.isConnected)
      forgetTrigger.focus()
  }
}
async function forget(): Promise<void> {
  const target = forgetTarget.value
  if (forgetting.value || !target || !(devices.get(target.deviceId)?.paired || devices.get(target.deviceId)?.blocked))
    return
  forgetting.value = true
  forgetError.value = undefined
  try {
    const answer = await kernel.call<null>('devices_forget', { deviceId: target.deviceId })
    if (disposed)
      return
    if (!answer.ok) {
      forgetError.value = answer.error
      return
    }
    // The command has removed the relationship even when a subsequent read fails.
    devices.remove(target.deviceId)
    notice.value = target.blocked
      ? messages.devices.unblocked(target.displayName)
      : messages.devices.forgotten(target.displayName)
    leaveForget(async () => {
      forgetTarget.value = undefined
      await refresh(true)
      await nextTick()
      if (!disposed)
        (document.getElementById('device-group-paired') ?? pageHeader.value?.$el)?.focus()
    })
  }
  finally {
    forgetting.value = false
  }
}

onScopeDispose(() => {
  disposed = true
})
</script>
