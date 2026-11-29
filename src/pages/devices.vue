<template>
  <!--
    A workspace page, but a narrow one: paired and nearby devices are two short lists whose rows carry a name, a
    platform and a couple of actions. At the shell's full 1200px those actions drifted ~700px from the name they belong
    to, which is the "controls pulled apart across a wide window" [03 §3](../../design-docs/ui-design/03-shell-and-navigation.md)
    warns against. The workspace width is therefore capped at 896px — wider than the reading measure, because the rows
    hold a name and an action set on one line, and narrower than a full workspace, because nothing here fills it.
  -->
  <section class="pb-4 max-w-4xl min-w-0" data-page-width="narrow-workspace">
    <div class="stack gap-4 sm:gap-6">
      <PageHeader ref="pageHeader" :title="messages.devices.title" tabindex="-1">
        <AButton v-if="scanState" size="small" class="touch-row-action" :loading="cancellingScan" :disabled="cancellingScan" @click="cancelScan">
          {{ messages.devices.cancelScan }}
        </AButton>
        <AButton v-else size="small" type="primary" class="touch-row-action" :loading="startingScan" :disabled="scanning" @click="scan">
          {{ startingScan ? messages.devices.scanning : messages.devices.scan }}
        </AButton>
      </PageHeader>

      <div v-if="snapshotError" class="stack gap-2">
        <ErrorNotice :code="snapshotError.code" :params="snapshotError.params" :actions="snapshotError.actions?.filter(action => action.kind !== 'retry')" />
        <p v-if="devices.cards.length" class="text-sm text-ink-dim m-0">
          {{ messages.devices.knownOnly }}
        </p>
        <div>
          <AButton :loading="refreshing" :disabled="refreshing" @click="refresh()">
            {{ messages.devices.refresh }}
          </AButton>
        </div>
      </div>
      <p v-if="notice" class="text-base m-0" role="status">
        {{ notice }}
      </p>
      <div v-if="missingTarget" class="stack gap-2 items-start" data-testid="missing-device">
        <p class="text-base m-0" role="status">
          {{ messages.devices.missingTarget }}
        </p>
        <AButton class="touch-row-action" @click="dismissMissingTarget">
          {{ messages.devices.showDevices }}
        </AButton>
      </div>

      <div v-if="scanning || scanReport || scanError" class="stack gap-2" aria-live="polite">
        <div v-if="scanError" class="stack gap-2">
          <ErrorNotice :code="scanError.code" :params="scanError.params" :actions="scanError.actions?.filter(action => action.kind !== 'retry')" />
          <p v-if="devices.cards.length" class="text-sm text-ink-dim m-0">
            {{ messages.devices.scanFailedKnown }}
          </p>
          <div v-if="scanError.retryable">
            <AButton :disabled="cancellingScan || (!failedCancelId && scanning)" @click="retryScan">
              {{ messages.actions.retry }}
            </AButton>
          </div>
        </div>
        <p v-else class="text-base text-ink-dim m-0 row flex-wrap gap-2">
          <span v-if="scanning" class="i-carbon-circle-dash animate-spin" aria-hidden="true" />
          <span>{{ scanReport === 'finished' && !scanning && !nearby.length ? messages.devices.scanEmpty : scanSummary }}</span>
          <span v-if="scanState">{{ messages.devices.scanProgress }} {{ scanState.found }}</span>
        </p>
        <DetailsButton v-if="scanState" :title="messages.devices.scanDetails">
          <dl class="m-0 py-2 gap-2 grid">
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
      <AEmpty v-else-if="ready && !snapshotError && !devices.cards.length && !scanning && !scanReport && !scanError" :description="messages.devices.empty">
        <template #image>
          <span class="i-carbon-devices text-xl text-ink-dim" aria-hidden="true" />
        </template>
      </AEmpty>

      <section v-if="devices.paired.length" :aria-label="messages.devices.paired" class="stack gap-0 min-w-0">
        <h2 ref="pairedHeading" class="text-base font-medium m-0" tabindex="-1">
          {{ messages.devices.paired }}
        </h2>
        <DeviceRow v-for="card in devices.paired" :key="card.deviceId" :card="card" :target="card.deviceId === targetId" @dismiss-target="clearTarget" @forget="askForget" />
      </section>
      <section v-if="nearby.length" :aria-label="messages.devices.nearby" class="stack gap-0 min-w-0">
        <h2 class="text-base font-medium m-0">
          {{ messages.devices.nearby }}
        </h2>
        <DeviceRow v-for="card in nearby" :key="card.deviceId" :card="card" :target="card.deviceId === targetId" @dismiss-target="clearTarget" @pair="startPair" />
      </section>
      <section v-if="previouslySeen.length" :aria-label="messages.devices.previouslySeen" class="stack gap-0 min-w-0">
        <h2 class="text-base font-medium m-0">
          {{ messages.devices.previouslySeen }}
        </h2>
        <DeviceRow v-for="card in previouslySeen" :key="card.deviceId" :card="card" :target="card.deviceId === targetId" @dismiss-target="clearTarget" />
      </section>
      <section v-if="blocked.length" :aria-label="messages.devices.blockedDevices" class="stack gap-0 min-w-0">
        <h2 class="text-base font-medium m-0">
          {{ messages.devices.blockedDevices }}
        </h2>
        <DeviceRow v-for="card in blocked" :key="card.deviceId" :card="card" :target="card.deviceId === targetId" @dismiss-target="clearTarget" @forget="askForget" />
      </section>
    </div>

    <AppDialog v-if="forgetTarget" v-slot="{ isDrawer }" :open="forgetVisible" :title="forgetTarget.blocked ? messages.devices.unblockTitle(forgetTarget.displayName) : messages.devices.forgetTitle(forgetTarget.displayName)" :closable="false" :mask-closable="!forgetting" :keyboard="!forgetting" @cancel="closeForget" @closed="finishForgetClose">
      <div class="stack gap-4">
        <p class="text-base m-0">
          {{ forgetTarget.blocked ? messages.devices.unblockHelp : messages.devices.forgetHelp }}
        </p>
        <p class="text-sm text-ink-dim font-mono m-0 break-all">
          {{ forgetTarget.deviceId }}
        </p>
        <ErrorNotice v-if="forgetError" :code="forgetError.code" :params="forgetError.params" :actions="forgetError.actions?.filter(action => action.kind !== 'retry')" />
        <div class="row gap-2 justify-end">
          <AButton v-if="!isDrawer" ref="keepButton" :disabled="forgetting" @click="closeForget">
            {{ messages.devices.forgetCancel }}
          </AButton>
          <AButton type="primary" danger :loading="forgetting" :disabled="forgetting || !(devices.get(forgetTarget.deviceId)?.paired || devices.get(forgetTarget.deviceId)?.blocked)" @click="forget">
            {{ forgetTarget.blocked ? messages.devices.unblock : messages.devices.forget }}
          </AButton>
        </div>
      </div>
    </AppDialog>
  </section>
</template>

<script setup lang="ts">
import type { DeviceCard, IpcError } from '@synra/protocol'
import { Button as AButton, Empty as AEmpty } from 'ant-design-vue'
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
const keepButton = ref<InstanceType<typeof AButton>>()
const pairedHeading = ref<HTMLElement>()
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
    keepButton.value?.$el.focus()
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
        (pairedHeading.value ?? pageHeader.value?.$el)?.focus()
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
