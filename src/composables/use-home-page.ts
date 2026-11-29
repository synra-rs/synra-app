import type { IntentCandidate, IntentRetry, IntentSnapshot, IpcError, ReceivedFile, TransferSnapshot } from '@synra/protocol'
import { storeToRefs } from 'pinia'
import { computed, onMounted, ref, watch } from 'vue'
import { kernel } from '../app/kernel'
import { messages } from '../messages'
import { errorSentence } from '../messages/errors'
import { detailOf } from '../messages/failure-detail'
import { useDevicesStore } from '../stores/devices'
import { useIntentsStore } from '../stores/intents'
import { useNoticesStore } from '../stores/notices'
import { useSettingsStore } from '../stores/settings'
import { formatBytes } from '../utils/format'
import { formatTime } from '../utils/locale-format'

export function useHomePage() {
  const devices = useDevicesStore()
  const settings = useSettingsStore()
  const askBeforeCancel = computed(() => settings.value('transfers.confirmCancel') !== false)
  const intentsStore = useIntentsStore()
  const { transfers } = storeToRefs(intentsStore)
  const intents = computed(() => [...intentsStore.intents].sort((a, b) => taskPriority(a) - taskPriority(b)))
  const error = ref<IpcError>()
  const received = ref<readonly ReceivedFile[]>([])
  const loaded = ref(false)
  const hasActivity = computed(() => !!(intents.value.length || transfers.value.length || received.value.length))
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
    const answer = await kernel.call<readonly ReceivedFile[]>('transfer_received')
    if (answer.ok)
      received.value = answer.value
    else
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
  const cancelling = ref<string | undefined>(undefined)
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
    cancelling.value = transfer.transferId
    error.value = undefined
    const answer = await kernel.call<null>('transfer_cancel', { transferId: transfer.transferId })
    cancelling.value = undefined
    if (!answer.ok)
      error.value = answer.error
  }
  async function load(): Promise<void> {
    error.value = undefined
    const [intentAnswer, transferAnswer, receivedAnswer] = await Promise.all([
      kernel.call<readonly IntentSnapshot[]>('intent_list'),
      kernel.call<readonly TransferSnapshot[]>('transfer_list'),
      kernel.call<readonly ReceivedFile[]>('transfer_received')
    ])
    if (intentAnswer.ok && transferAnswer.ok)
      intentsStore.applySnapshot({ intents: intentAnswer.value, transfers: transferAnswer.value })
    if (receivedAnswer.ok)
      received.value = receivedAnswer.value
    if (!intentAnswer.ok)
      reportReadFailure('intent_list', intentAnswer.error)
    else if (!transferAnswer.ok)
      reportReadFailure('transfer_list', transferAnswer.error)
    else if (!receivedAnswer.ok)
      reportReadFailure('transfer_received', receivedAnswer.error)
    loaded.value = true
  }
  const deciding = ref<string | undefined>(undefined)
  async function decide(intent: IntentSnapshot, decision: Record<string, unknown>): Promise<void> {
    error.value = undefined
    deciding.value = intent.intentId
    const answer = await kernel.call<null>('intent_decide', {
      intentId: intent.intentId,
      decision
    })
    deciding.value = undefined
    if (!answer.ok) {
      error.value = answer.error
      return
    }
    await load()
  }
  async function accept(intent: IntentSnapshot, candidate: IntentCandidate): Promise<void> {
    await decide(intent, { decision: 'accept', deviceId: candidate.deviceId })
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
  function taskPriority(intent: IntentSnapshot): number {
    if (intent.state === 'choosing' || intent.state === 'confirming')
      return 0
    return canDecline(intent)
      ? 1
      : 2
  }
  function deviceName(deviceId: string): string {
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
    accept,
    decline,
    canDecline,
    deviceName,
    intentStateLabel,
    intentStateColor,
    retryLabel,
    intentError,
    intents,
    transfers
  }
}
