import type { SequencedKernelEvent } from '@synra/protocol'
import { createPinia, setActivePinia } from 'pinia'
import { expect, it, vi } from 'vitest'
import { startEvents } from '@/app/events'
import { KernelClient } from '@/ipc/client'
import { DEVICES, IDENTITY, INTENTS, PLUGINS } from '@/ipc/fake-kernel-fixtures'
import { useDevicesStore } from '@/stores/devices'
import { useIntentsStore } from '@/stores/intents'
import { usePluginsStore } from '@/stores/plugins'
import { useSettingsStore } from '@/stores/settings'

it('repairs every snapshot after a gap and retries a refused read before clearing staleness', async () => {
  setActivePinia(createPinia())
  vi.useFakeTimers()
  let deliver!: (payload: unknown) => void
  const snapshots: Record<string, unknown> = {
    devices_snapshot: { identity: IDENTITY, devices: DEVICES },
    devices_pairing_snapshot: { phase: 'idle' },
    devices_input_snapshot: {},
    plugins_list: { code: 'timeout', message: 'error.timeout', retryable: true },
    config_get: {
      values: { 'ui.theme': 'dark' },
      overridden: ['ui.theme']
    },
    intent_list: INTENTS,
    transfer_list: [],
    transfer_received: []
  }
  const invoke = vi.fn(async (command: string) => {
    if (!(command in snapshots))
      throw new Error(`Unexpected command ${command}`)
    return snapshots[command]
  })
  const client = new KernelClient({
    invoke,
    listen: async (_channel, handler) => {
      deliver = handler
      return () => {}
    }
  })
  const stream = await startEvents(client)
  try {
    invoke.mockClear()
    for (const seq of [1, 4]) {
      deliver({
        seq,
        at: seq,
        type: 'deviceCardUpdated',
        payload: DEVICES[0]!
      } satisfies SequencedKernelEvent)
    }
    await vi.advanceTimersByTimeAsync(0)

    expect(invoke.mock.calls.map(([command]) => command)).toEqual(Object.keys(snapshots))
    expect(useDevicesStore().cards).toEqual(DEVICES)
    expect(useIntentsStore().intents).toEqual(INTENTS)
    expect(useSettingsStore().value('ui.theme')).toBe('dark')
    expect(stream.dispatcher.isStale).toBe(true)

    invoke.mockClear()
    snapshots.plugins_list = PLUGINS
    await vi.advanceTimersByTimeAsync(1000)
    expect(invoke.mock.calls.map(([command]) => command)).toEqual(['plugins_list'])
    expect(usePluginsStore().plugins).toEqual(PLUGINS)
    expect(stream.dispatcher.isStale).toBe(false)
  }
  finally {
    await stream.stop()
    vi.useRealTimers()
  }
})
