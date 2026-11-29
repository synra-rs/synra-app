import type { IpcError, ScanOptions } from '@synra/protocol'
import { computed, onMounted, onScopeDispose, ref, watch } from 'vue'
import { kernel } from '../app/kernel'
import { messages } from '../messages'
import { useDevicesStore } from '../stores/devices'

export function useDeviceDiscovery() {
  const devices = useDevicesStore()
  let disposed = false
  const snapshotError = ref<IpcError>()
  const refreshing = ref(false)
  const ready = computed(() => devices.hasSnapshot)
  async function refresh(afterChange = false): Promise<boolean> {
    refreshing.value = true
    try {
      const answer = await devices.read(kernel, afterChange)
      if (disposed)
        return false
      snapshotError.value = answer.ok ? undefined : answer.error
      return answer.ok
    }
    finally {
      refreshing.value = false
    }
  }
  onMounted(() => {
    if (!ready.value)
      void refresh()
  })

  const NETWORK_SCAN: ScanOptions = { includePaired: false, cachedOnly: false }
  const CACHED_SCAN: ScanOptions = { includePaired: false, cachedOnly: true }
  const startingScan = ref(false)
  const cancellingScan = ref(false)
  const stopAccepted = ref(false)
  const scanState = computed(() => devices.scan)
  const scanning = computed(() => startingScan.value || devices.scanning || cancellingScan.value)
  const scanReport = ref<'finished' | 'stopRequested' | 'cached'>()
  const scanError = ref<IpcError>()
  const failedCancelId = ref<string>()
  let scanGeneration = 0
  const scanSummary = computed(() => scanning.value
    ? stopAccepted.value ? messages.devices.scanStopping : messages.devices.scanning
    : scanReport.value === 'cached'
      ? messages.devices.scanCached
      : scanReport.value === 'stopRequested'
        ? messages.devices.scanStopped
        : messages.devices.scanFinished)

  async function scan(): Promise<void> {
    if (scanning.value)
      return
    startingScan.value = true
    stopAccepted.value = false
    scanReport.value = undefined
    scanError.value = undefined
    failedCancelId.value = undefined
    try {
      const answer = await kernel.call<string>('devices_scan_start', { opts: NETWORK_SCAN })
      if (disposed)
        return
      if (!answer.ok) {
        if (answer.error.code !== 'unsupported') {
          scanError.value = answer.error
          return
        }
        const cached = await kernel.call<string>('devices_scan_start', { opts: CACHED_SCAN })
        if (disposed)
          return
        if (!cached.ok) {
          scanError.value = cached.error
          return
        }
        scanReport.value = 'cached'
      }
      const refreshed = await refresh(true)
      if (refreshed && !disposed && !devices.scanning && scanReport.value !== 'cached')
        scanReport.value = stopAccepted.value ? 'stopRequested' : 'finished'
    }
    finally {
      startingScan.value = false
    }
  }

  async function cancelScan(): Promise<void> {
    const id = scanState.value?.scanId
    if (!id || cancellingScan.value)
      return
    const generation = scanGeneration
    cancellingScan.value = true
    scanError.value = undefined
    failedCancelId.value = id
    try {
      const answer = await kernel.call<null>('devices_scan_cancel', { scanId: id })
      if (disposed)
        return
      if (!answer.ok) {
        scanError.value = answer.error
        return
      }
      stopAccepted.value = generation === scanGeneration && (!scanState.value || scanState.value.scanId === id)
      const refreshed = await refresh(true)
      if (refreshed && !disposed && !startingScan.value && !devices.scanning && stopAccepted.value)
        scanReport.value = 'stopRequested'
    }
    finally {
      cancellingScan.value = false
    }
  }

  async function retryScan(): Promise<void> {
    if (failedCancelId.value) {
      if (scanState.value?.scanId === failedCancelId.value)
        await cancelScan()
      else if (await refresh())
        scanError.value = undefined
    }
    else {
      await scan()
    }
  }
  watch(() => devices.scan?.scanId, (scanId, previousId) => {
    if (scanId && scanId !== previousId) {
      scanGeneration += 1
      stopAccepted.value = false
      scanReport.value = undefined
    }
  }, { flush: 'sync' })
  watch(() => devices.scanning, (running, wasRunning) => {
    if (wasRunning && !running && !startingScan.value && !cancellingScan.value && !scanError.value && scanReport.value !== 'cached')
      scanReport.value = stopAccepted.value ? 'stopRequested' : 'finished'
  })
  onScopeDispose(() => {
    disposed = true
  })
  return {
    snapshotError,
    refreshing,
    ready,
    refresh,
    startingScan,
    cancellingScan,
    scanState,
    scanning,
    scanReport,
    scanError,
    failedCancelId,
    scanSummary,
    scan,
    cancelScan,
    retryScan
  }
}
