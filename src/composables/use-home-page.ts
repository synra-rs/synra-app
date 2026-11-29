import type { IntentCandidate, IntentRetry, IntentSnapshot, IpcError, TransferSnapshot } from '@synra/protocol'
import { storeToRefs } from 'pinia'
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { kernel } from '../app/kernel'
import { messages } from '../messages'
import { errorSentence } from '../messages/errors'
import { detailOf } from '../messages/failure-detail'
import { useDevicesStore } from '../stores/devices'
import { useIntentsStore } from '../stores/intents'
import { useNoticesStore } from '../stores/notices'
import { usePluginsStore } from '../stores/plugins'
import { useSettingsStore } from '../stores/settings'
import { formatBytes } from '../utils/format'
import { formatTime } from '../utils/locale-format'

export function useHomePage() {
  const devices = useDevicesStore()
  const settings = useSettingsStore()
  const askBeforeCancel = computed(() => settings.value('transfers.confirmCancel') !== false)
  const intentsStore = useIntentsStore()
  const plugins = usePluginsStore()
  const { received, transfers } = storeToRefs(intentsStore)
  const taskGroups = computed(() => {
    const attention: IntentSnapshot[] = []
    const ongoing: IntentSnapshot[] = []
    const history: IntentSnapshot[] = []
    for (const intent of [...intentsStore.intents].sort((a, b) => b.startedAtMs - a.startedAtMs)) {
      if (needsAttention(intent))
        attention.push(intent)
      else if (canDecline(intent))
        ongoing.push(intent)
      else
        history.push(intent)
    }
    return { attention, ongoing, history }
  })
  watch(() => !plugins.hasSnapshot && intentsStore.intents.some(intent => intent.pluginId), (needsNames) => {
    if (needsNames)
      void plugins.read(kernel)
  }, { immediate: true })
  const error = ref<IpcError>()
  const loaded = ref(false)
  const hasActivity = computed(() => !!(intentsStore.intents.length || transfers.value.length || received.value.length))
  function reportReadFailure(command: string, failure: IpcError): void {
    const actions = failure.actions ?? []
    error.value = failure.retryable && !actions.some(action => action.kind === 'retry')
      ? {
          ...failure,
          actions: [
            ...actions,
            { kind: 'retry' }
          ]
        }
      : failure
    console.warn(`Synra home ${command}`, failure.code, detailOf(failure.params) ?? failure.message)
  }
  async function refreshReceived(): Promise<void> {
    const answer = await intentsStore.readReceived(kernel, true)
    if (!answer.ok)
      reportReadFailure('transfer_received', answer.error)
  }
  const notices = useNoticesStore()
  watch(() => notices.latest?.id, (latestId, previousId) => {
    // Dismissing the newest banner reveals an older one; that is not a new file and must not trigger another read.
    if (latestId === undefined || (previousId !== undefined && latestId <= previousId))
      return
    if (notices.latest?.message === 'notice.received')
      void refreshReceived()
  })
  const cancelling = reactive(new Set<string>())
  function percentOf(transfer: TransferSnapshot): number {
    if (transfer.totalBytes <= 0)
      return 0
    return Math.min(100, Math.round((transfer.receivedBytes / transfer.totalBytes) * 100))
  }
  function progressLabel(transfer: TransferSnapshot): string {
    return messages.home.inFlight.progress
      .replace('{done}', formatBytes(transfer.receivedBytes))
      .replace('{total}', formatBytes(transfer.totalBytes))
  }
  function directionOf(transfer: TransferSnapshot): string {
    return transfer.direction === 'receive'
      ? messages.home.inFlight.receiving
      : messages.home.inFlight.sending
  }
  function stateLabel(transfer: TransferSnapshot): string {
    return messages.home.inFlight.states[transfer.state as keyof typeof messages.home.inFlight.states] ?? transfer.state
  }
  async function cancelTransfer(transfer: TransferSnapshot): Promise<void> {
    const id = transfer.transferId
    if (cancelling.has(id))
      return
    cancelling.add(id)
    error.value = undefined
    try {
      const answer = await kernel.call<null>('transfer_cancel', { transferId: id })
      if (!answer.ok)
        error.value = answer.error
    }
    finally {
      cancelling.delete(id)
    }
  }
  async function load(): Promise<void> {
    error.value = undefined
    const [intentAnswer, transferAnswer, receivedAnswer] = await Promise.all([
      intentsStore.readIntents(kernel, true),
      intentsStore.readTransfers(kernel, true),
      intentsStore.readReceived(kernel, true)
    ])
    if (!intentAnswer.ok)
      reportReadFailure('intent_list', intentAnswer.error)
    else if (!transferAnswer.ok)
      reportReadFailure('transfer_list', transferAnswer.error)
    else if (!receivedAnswer.ok)
      reportReadFailure('transfer_received', receivedAnswer.error)
    loaded.value = true
  }
  const deciding = reactive(new Set<string>())
  const decisionErrors = reactive(new Map<string, Pick<IpcError, 'code' | 'params' | 'actions'>>())
  async function decide(intent: IntentSnapshot, decision: Record<string, unknown>): Promise<void> {
    const id = intent.intentId
    if (deciding.has(id))
      return
    decisionErrors.delete(id)
    deciding.add(id)
    try {
      const answer = await kernel.call<null>('intent_decide', { intentId: id, decision })
      if (!answer.ok) {
        decisionErrors.set(id, {
          code: answer.error.code,
          params: answer.error.params,
          actions: answer.error.actions?.filter(action => action.kind !== 'retry') ?? []
        })
        return
      }
      await load()
    }
    finally {
      deciding.delete(id)
    }
  }
  async function accept(intent: IntentSnapshot, candidate: IntentCandidate, choiceIndex: number): Promise<void> {
    if (!canAccept(intent))
      return
    if (choosesPlugin(intent)) {
      const action = intent.prompt?.options[choiceIndex]
      await decide(intent, { decision: 'choosePlugin', pluginId: candidate.pluginId, action })
      return
    }
    if (!candidate.online)
      return
    await decide(intent, intent.state === 'confirming'
      ? { decision: 'acceptDefault' }
      : { decision: 'accept', deviceId: candidate.deviceId })
  }
  async function decline(intent: IntentSnapshot): Promise<void> {
    await decide(intent, { decision: 'decline', reason: null })
  }
  function canDecline(intent: IntentSnapshot): boolean {
    return ![
      'succeeded',
      'failed',
      'noHandler',
      'timedOut',
      'refused',
      'cancelled'
    ].includes(intent.state)
  }
  function canAccept(intent: IntentSnapshot): boolean {
    return intent.state === 'choosing' || intent.state === 'confirming'
  }
  function choosesPlugin(intent: IntentSnapshot): boolean {
    return intent.state === 'choosing' && (intent.prompt?.message === 'intent.choosePlugin' || (intent.candidates?.length ?? 0) > 1)
  }
  function taskChoices(intent: IntentSnapshot): readonly IntentCandidate[] {
    const candidates = intent.candidates ?? []
    const candidate = candidates[0]
    if (!candidate || intent.state !== 'choosing' || choosesPlugin(intent))
      return candidates
    return [
      candidate,
      ...devices.paired.filter(device => device.deviceId !== candidate.deviceId).map(device => ({
        ...candidate,
        deviceId: device.deviceId,
        online: device.online
      }))
    ]
  }
  function needsAttention(intent: IntentSnapshot): boolean {
    return canAccept(intent) || !!intent.retry?.gaveUp || [
      'failed',
      'noHandler',
      'timedOut',
      'refused'
    ].includes(intent.state)
  }
  function pluginTitle(pluginId: string): string {
    return plugins.plugin(pluginId)?.title || pluginId
  }
  function deviceName(deviceId: string): string {
    if (devices.identity?.deviceId === deviceId)
      return messages.home.received.thisDevice
    return devices.byId.get(deviceId)?.displayName ?? deviceId
  }
  function intentStateLabel(state: string): string {
    return (messages.home.received.states as Record<string, string | undefined>)[state] ?? state
  }
  function intentStateColor(state: string): string {
    if (state === 'succeeded')
      return 'success'
    if (state === 'failed' || state === 'timedOut' || state === 'refused')
      return 'error'
    if (state === 'noHandler')
      return 'warning'
    if (state === 'matching' || state === 'choosing' || state === 'confirming' || state === 'dispatching')
      return 'processing'
    return 'default'
  }
  function retryLabel(retry: IntentRetry): string {
    if (retry.gaveUp)
      return messages.home.received.noAnswer
    const template = retry.nextAtMs === undefined
      ? messages.home.received.retrying
      : messages.home.received.retryingAt
    return template
      .replace('{attempts}', String(retry.attempts))
      .replace('{max}', String(retry.maxAttempts))
      .replace('{time}', retry.nextAtMs === undefined
        ? ''
        : formatClock(retry.nextAtMs))
  }
  function formatClock(at: number): string {
    return formatTime(at, true)
  }
  function intentError(intent: IntentSnapshot): string {
    const error = intent.error
    if (!error)
      return ''
    return errorSentence(error.code)
  }
  onMounted(load)
  return {
    askBeforeCancel,
    error,
    loaded,
    hasActivity,
    received,
    cancelling,
    percentOf,
    progressLabel,
    directionOf,
    stateLabel,
    cancelTransfer,
    load,
    deciding,
    decisionErrors,
    accept,
    decline,
    canAccept,
    choosesPlugin,
    taskChoices,
    canDecline,
    deviceName,
    pluginTitle,
    intentStateLabel,
    intentStateColor,
    retryLabel,
    intentError,
    taskGroups,
    transfers
  }
}
