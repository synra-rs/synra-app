/**
 * Where kernel events become store changes.
 *
 * # Why this is a module rather than three lines in `main.ts`
 *
 * Because it is the one place that decides **which** event kinds this build understands, and that decision deserves a
 * name. `main.ts` is three lines on purpose; a dispatcher wired inline there would be the first exception, and the
 * second would be the store that registered itself.
 *
 * # What it wires
 *
 * The dispatcher keeps one sequence for the kernel channel. A gap requires a new snapshot for every stateful store.
 */

import type { SequencedKernelEvent } from '@synra/protocol'

import type { KernelClient } from '../ipc/client'
import { publishWireLine } from '../debug/wire-stream'
import { KERNEL_EVENT_CHANNEL } from '../ipc/channel'
import { EventDispatcher } from '../ipc/dispatcher'
import { useDevicesStore } from '../stores/devices'
import { useInputStore } from '../stores/input'
import { useIntentsStore } from '../stores/intents'
import { useNoticesStore } from '../stores/notices'
import { usePairingStore } from '../stores/pairing'
import { usePluginsStore } from '../stores/plugins'
import { useSettingsStore } from '../stores/settings'
import { kernel } from './kernel'

/** What the caller keeps, so a test — or a future hot-reload — can stop the stream. */
export interface StartedEvents {
  /** The dispatcher, exposed for the counters a diagnostic screen will want. */
  readonly dispatcher: EventDispatcher
  /** Stops listening. The kernel keeps publishing; nobody is reading the channel. */
  readonly stop: () => Promise<void>
}

/**
 * Starts the event stream into the stores.
 *
 * `client` is a parameter rather than the imported singleton so a test supplies a fake bridge without touching
 * `window` — the same reason `bridgeFor` takes its candidate.
 */
export async function startEvents(client: KernelClient = kernel): Promise<StartedEvents> {
  const devices = useDevicesStore()
  const pairing = usePairingStore()
  const input = useInputStore()
  const plugins = usePluginsStore()
  const settings = useSettingsStore()
  const intents = useIntentsStore()
  const snapshotReads = [
    () => devices.read(client, true),
    () => pairing.read(client),
    () => input.read(client),
    () => plugins.read(client, true),
    () => settings.read(client),
    () => intents.readIntents(client, true),
    () => intents.readTransfers(client, true),
    () => intents.readReceived(client, true)
  ]
  let outstanding = snapshotReads
  let recoveryGeneration = 0
  let recovering = false
  let stopped = false
  let retry: ReturnType<typeof setTimeout> | undefined

  const dispatcher = new EventDispatcher(() => {
    recoveryGeneration++
    outstanding = snapshotReads
    if (!recovering && retry === undefined)
      void recover()
  })

  async function recover(): Promise<void> {
    const started = recoveryGeneration
    recovering = true
    const reads = outstanding
    const answers = await Promise.allSettled(reads.map(read => read()))
    recovering = false
    if (stopped)
      return
    if (started === recoveryGeneration) {
      outstanding = reads.filter((_, index) => {
        const answer = answers[index]
        return answer?.status !== 'fulfilled' || !answer.value.ok
      })
    }
    if (!outstanding.length) {
      dispatcher.snapshotTaken()
      return
    }
    // A second gap invalidates the whole round. Retry failed reads without a flood of IPC calls.
    if (started !== recoveryGeneration || dispatcher.isStale) {
      const delay = started === recoveryGeneration
        ? 1000
        : 0
      retry = setTimeout(() => {
        retry = undefined
        void recover()
      }, delay)
    }
  }

  dispatcher.on('deviceCardUpdated', (event) => {
    devices.apply(event)
  })
  dispatcher.on('deviceRemoved', (event) => {
    devices.apply(event)
  })
  // A scan is not a device: its progress is a transient the page reads from the scan state it already asked for, so the
  // response is to re-read rather than to model a second copy of it here.
  dispatcher.on('scanUpdated', () => {
    void devices.read(client, true)
  })
  dispatcher.on('pairingUpdated', (event) => {
    pairing.apply(event)
    if (event.payload.phase === 'done')
      void devices.read(client, true)
  })
  dispatcher.on('inputUpdated', event => input.apply(event))

  // ★ The two facts that had no consumer until now: an intent arriving and a transfer moving. `apply` answers whether the
  // store recognised the event, and a `false` here is a bug in this file rather than a missed event — every kind the
  // store knows is registered above, so the dispatcher's "unknown kind" path stays for kinds *this build* lacks.
  // ★ A plugin card arrives with the event, so the plugins page no longer re-reads the list to show it.
  dispatcher.on('pluginUpdated', (event) => {
    plugins.apply(event)
  })
  // ★ A health change carries no card, but the card already on screen has to stop saying "active" the moment the
  // ladder faults it. The store updates the one field it owns; the rest of the card is still what the last list said.
  dispatcher.on('pluginHealthChanged', (event) => {
    plugins.markHealth(event.payload.pluginId, event.payload.health, event.payload.explanation)
  })

  // A configuration change carries the whole picture, so it is applied rather than re-read.
  dispatcher.on('configUpdated', (event) => {
    settings.apply(event)
  })

  dispatcher.on('intentUpdated', (event) => {
    intents.apply(event)
  })
  dispatcher.on('intentFinished', (event) => {
    intents.apply(event)
  })
  dispatcher.on('transferUpdated', (event) => {
    intents.apply(event)
  })
  dispatcher.on('transferFinished', (event) => {
    intents.apply(event)
  })

  // ★ The one event with no page of its own: a received file is news wherever the user happens to be. The root draws a
  // small bounded stack so a burst of background events remains visible without entering the page content flow.
  const notices = useNoticesStore()
  dispatcher.on('debugWire', event => publishWireLine(event.payload))
  dispatcher.on('notice', (event) => {
    notices.apply(event)
  })

  const stop = await client.subscribe(KERNEL_EVENT_CHANNEL, (payload) => {
    dispatcher.accept(payload as SequencedKernelEvent)
  })
  await pairing.read(client)
  await input.read(client)

  return {
    dispatcher,
    stop: async () => {
      stopped = true
      clearTimeout(retry)
      stop()
    }
  }
}
