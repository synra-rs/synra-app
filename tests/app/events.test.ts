/**
 * The wiring: an envelope on the channel reaches a store, and a kind this build does not know makes it re-read.
 *
 * A dispatcher test already proves the sequence judgement. What is tested here is the **wiring** — that the channel is
 * subscribed, that a device event lands in the store, and that an unknown kind ends in a snapshot call rather than in
 * silence.
 */

import type { DeviceCard, DevicesSnapshot, SequencedKernelEvent } from '@synra/protocol'
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { startEvents } from '@/app/events'
import { subscribeWireLines } from '@/debug/wire-stream'
import { KERNEL_EVENT_CHANNEL } from '@/ipc/channel'
import { KernelClient } from '@/ipc/client'
import { DEVICES, IDENTITY, PEER_ID } from '@/ipc/fake-kernel-fixtures'
import { useDevicesStore } from '@/stores/devices'
import { useIntentsStore } from '@/stores/intents'
import { usePairingStore } from '@/stores/pairing'
import { usePluginsStore } from '@/stores/plugins'
import { useSettingsStore } from '@/stores/settings'

/**
 * A client over a bridge that records calls and hands back a listener.
 *
 * The snapshot call **fails** on purpose: `snapshotTaken` is only called when a snapshot arrived, so a failing re-read
 * is the case that must not mark the picture whole — and it keeps this file free of a `DevicesSnapshot` fixture that
 * only exists to be thrown away.
 */
function harness() {
  const listeners = new Map<string, (payload: unknown) => void>()
  const invoke = vi.fn(async () => {
    throw new Error('the kernel is not reachable in this test')
  })
  const client = new KernelClient({
    invoke,
    listen: async (event: string, handler: (payload: unknown) => void) => {
      listeners.set(event, handler)
      return () => listeners.delete(event)
    }
  } as never)
  return { client, invoke, listeners }
}

function card(id: string): DeviceCard {
  return { ...DEVICES[0], deviceId: id } as DeviceCard
}

beforeEach(() => {
  setActivePinia(createPinia())
})

it('routes diagnostic frames without starting snapshot reads', async () => {
  const { client, invoke, listeners } = harness()
  const line = {
    atMs: 1,
    direction: 'sent',
    peer: 'peer',
    label: 'pair',
    bytes: 4
  }
  const observe = vi.fn()
  const unsubscribe = subscribeWireLines(observe)
  const started = await startEvents(client)
  invoke.mockClear()
  listeners.get(KERNEL_EVENT_CHANNEL)!({
    seq: 1,
    at: 1,
    type: 'debugWire',
    payload: line
  })
  expect(observe).toHaveBeenCalledWith(line)
  expect(invoke).not.toHaveBeenCalled()
  unsubscribe()
  await started.stop()
})

describe('the event stream', () => {
  it('refreshes again when a pairing completion overtakes an in-flight device snapshot', async () => {
    const pending: Array<(value: DevicesSnapshot) => void> = []
    let deliver: ((payload: unknown) => void) | undefined
    const client = new KernelClient({
      invoke: async command => command === 'devices_pairing_snapshot'
        ? { phase: 'idle' }
        : command === 'devices_input_snapshot'
          ? {}
          : new Promise<DevicesSnapshot>((resolve) => { pending.push(resolve) }),
      listen: async (_channel, handler) => {
        deliver = handler
        return () => {}
      }
    })
    await startEvents(client)
    const store = useDevicesStore()
    const snapshot: DevicesSnapshot = {
      identity: { ...IDENTITY },
      devices: [
        card(PEER_ID)
      ]
    }
    deliver?.({
      seq: 1,
      at: 1,
      type: 'pairingUpdated',
      payload: { phase: 'done', outcome: 'paired' }
    })
    deliver?.({
      seq: 2,
      at: 2,
      type: 'pairingUpdated',
      payload: { phase: 'done', outcome: 'paired' }
    })
    expect(pending).toHaveLength(1)
    pending[0]?.({ ...snapshot, devices: [] })
    await vi.waitFor(() => expect(pending).toHaveLength(2))
    pending[1]?.(snapshot)
    await vi.waitFor(() => expect(store.get(PEER_ID)?.deviceId).toBe(PEER_ID))
  })
  it('delivers incoming pairing requests without a page subscriber and rereads devices on completion', async () => {
    const { client, listeners, invoke } = harness()
    await startEvents(client)
    const store = usePairingStore()
    listeners.get(KERNEL_EVENT_CHANNEL)?.({
      seq: 1,
      at: 1,
      type: 'pairingUpdated',
      payload: {
        phase: 'asked',
        ask: {
          code: '000123',
          deviceId: PEER_ID,
          displayName: 'PC',
          platform: 'desktop'
        }
      }
    } satisfies SequencedKernelEvent)
    expect(store.visible).toBe(true)
    expect(store.snapshot.ask?.code).toBe('000123')
    invoke.mockClear()
    listeners.get(KERNEL_EVENT_CHANNEL)?.({
      seq: 2,
      at: 2,
      type: 'pairingUpdated',
      payload: { phase: 'done', outcome: 'paired' }
    } satisfies SequencedKernelEvent)
    expect(invoke).toHaveBeenCalledWith('devices_snapshot', {})
    expect(store.snapshot.outcome).toBe('paired')
  })
  it('subscribes to the one channel the shell emits on', async () => {
    const { client, listeners } = harness()

    await startEvents(client)

    expect(listeners.has(KERNEL_EVENT_CHANNEL)).toBe(true)
  })

  it('applies a device card to the store', async () => {
    // ★ The end of the road this round added: shell emits → channel → dispatcher → store. Before it, the store only ever
    // heard from a page that asked for a snapshot.
    const { client, listeners } = harness()
    const store = useDevicesStore()

    await startEvents(client)
    listeners.get(KERNEL_EVENT_CHANNEL)?.({
      seq: 1,
      at: 1,
      type: 'deviceCardUpdated',
      payload: card(PEER_ID)
    } satisfies SequencedKernelEvent)

    expect(store.get(PEER_ID)?.deviceId).toBe(PEER_ID)
  })

  it('re-reads a snapshot when the kind is one this build does not handle', async () => {
    // Silence would leave the page looking current and being wrong — the failure the sequence tracker exists to make
    // visible. One extra call is the price of "I am out of date".
    const { client, invoke, listeners } = harness()

    await startEvents(client)
    invoke.mockClear()
    listeners.get(KERNEL_EVENT_CHANNEL)?.({
      seq: 1,
      at: 1,
      // ★ A kind **this build** does not register — not `pluginUpdated`, which was this test's example until the plugins
      // store learned it. The distinction the test is about is "no handler", which is a property of this file's wiring
      // rather than of the kernel's enum; a fabricated name is the honest way to say that, and the cast says it too.
      type: 'aKindThisBuildDoesNotKnow',
      payload: {}
    } as unknown as SequencedKernelEvent)

    expect(invoke).toHaveBeenCalledWith('devices_snapshot', {})
  })

  it('stops listening when the caller stops it', async () => {
    const { client, listeners } = harness()
    const started = await startEvents(client)

    await started.stop()

    expect(listeners.has(KERNEL_EVENT_CHANNEL)).toBe(false)
  })

  it('applies a plugin card to the plugins store', async () => {
    // ★ The wiring added when the plugins page stopped re-reading on every event: a `pluginUpdated` must reach the store
    // itself, or the page falls back to whatever it read at mount. Asserted on the store, not on a DOM.
    const { client, listeners } = harness()
    const plugins = usePluginsStore()

    await startEvents(client)
    listeners.get(KERNEL_EVENT_CHANNEL)?.({
      seq: 1,
      at: 1,
      type: 'pluginUpdated',
      payload: {
        pluginId: '@acme/hello',
        title: 'Hello',
        version: '1.0.0',
        localSource: false,
        publisher: 'acme',
        enabled: true,
        state: 'active',
        hybrid: false,
        granted: [],
        denied: [],
        requested: []
      }
    } as unknown as SequencedKernelEvent)

    expect(plugins.plugin('@acme/hello')?.enabled).toBe(true)
  })

  it('applies an intent to the intents store', async () => {
    // Every store the dispatcher routes to gets the same assertion, because the alternative is a `switch` that grows a case
    // nobody notices is wrong: routing `intentUpdated` into the device store would leave the home page stale, and this file
    // would stay green.
    const { client, listeners } = harness()
    const intents = useIntentsStore()

    await startEvents(client)
    listeners.get(KERNEL_EVENT_CHANNEL)?.({
      seq: 1,
      at: 1,
      type: 'intentUpdated',
      payload: {
        intentId: 'intent-1',
        state: 'succeeded',
        pluginId: '@acme/hello',
        candidates: [],
        startedAtMs: 0
      }
    } as unknown as SequencedKernelEvent)

    expect(intents.intent('intent-1')?.state).toBe('succeeded')
  })

  it('applies a configuration to the settings store', async () => {
    const { client, listeners } = harness()
    const settings = useSettingsStore()

    await startEvents(client)
    listeners.get(KERNEL_EVENT_CHANNEL)?.({
      seq: 1,
      at: 1,
      type: 'configUpdated',
      payload: {
        values: { 'ui.theme': 'dark' },
        overridden: ['ui.theme']
      }
    } as unknown as SequencedKernelEvent)

    expect(settings.value('ui.theme')).toBe('dark')
  })
})
