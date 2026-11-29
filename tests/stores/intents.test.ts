/**
 * What the intents store does with the four events it knows.
 *
 * The interesting cases are not "it appends": they are that a second `intentUpdated` **replaces in place** (so the row
 * the user is reading does not jump), that a `*Finished` **removes** rather than marking, and that an event about a
 * different kind is refused so its caller can re-read instead of assuming nothing happened.
 */

import type { IntentSnapshot, TransferSnapshot } from '@synra/protocol'
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { KernelClient } from '@/ipc/client'
import { useIntentsStore } from '@/stores/intents'

function intent(intentId: string, overrides: Partial<IntentSnapshot> = {}): IntentSnapshot {
  return {
    intentId,
    summary: '',
    state: 'awaiting-choice',
    candidates: [],
    ...overrides
  } as IntentSnapshot
}

function transfer(transferId: string, overrides: Partial<TransferSnapshot> = {}): TransferSnapshot {
  return {
    transferId,
    direction: 'send',
    state: 'active',
    ...overrides
  } as TransferSnapshot
}

beforeEach(() => {
  setActivePinia(createPinia())
})

describe('the intents store', () => {
  it('applies an arrival and then a replacement in place', async () => {
    const store = useIntentsStore()

    expect(store.apply({
      type: 'intentUpdated',
      payload: intent('a')
    })).toBe(true)
    expect(store.apply({
      type: 'intentUpdated',
      payload: intent('b')
    })).toBe(true)
    expect(store.apply({
      type: 'intentUpdated',
      payload: intent('a', { state: 'delivering' })
    })).toBe(true)

    expect(store.intents.map(i => i.intentId)).toEqual(['a', 'b'])
    expect(store.intent('a')?.state).toBe('delivering')
  })

  it('removes a finished intent', async () => {
    const store = useIntentsStore()
    store.apply({
      type: 'intentUpdated',
      payload: intent('a')
    })
    store.apply({
      type: 'intentUpdated',
      payload: intent('b')
    })

    store.apply({
      type: 'intentFinished',
      payload: { intentId: 'a' }
    })

    expect(store.intents.map(i => i.intentId)).toEqual(['b'])
  })

  it('keeps transfers apart from intents', async () => {
    const store = useIntentsStore()

    store.apply({
      type: 'transferUpdated',
      payload: transfer('t1')
    })

    expect(store.transfers.map(t => t.transferId)).toEqual(['t1'])
    expect(store.intents).toHaveLength(0)
  })

  it('drops a finished transfer', async () => {
    const store = useIntentsStore()
    store.apply({
      type: 'transferUpdated',
      payload: transfer('t1')
    })

    store.apply({
      type: 'transferFinished',
      payload: { transferId: 't1' }
    })

    expect(store.transfers).toHaveLength(0)
  })

  it('refuses an event about something else, so the caller re-reads', () => {
    // ★ The same contract the device store has: `false` is not "nothing happened", it is "I cannot place this".
    const store = useIntentsStore()

    expect(store.apply({ type: 'deviceCardUpdated', payload: {} } as never)).toBe(false)
  })

  it('does not restore a completed transfer from a delayed recovery read', async () => {
    const store = useIntentsStore()
    const row = transfer('first')
    store.applySnapshot({
      intents: [
        intent('task')
      ],
      transfers: [row]
    })
    const finishes: ((value: unknown) => void)[] = []
    const client = new KernelClient({
      invoke: () => new Promise((resolve) => { finishes.push(resolve) }),
      listen: async () => () => {}
    })
    const read = store.readTransfers(client)
    store.apply({
      type: 'transferFinished',
      payload: { transferId: 'first' }
    })
    finishes[0]!([row])
    await vi.waitFor(() => expect(finishes).toHaveLength(2))
    expect(store.transfers).toEqual([])
    finishes[1]!([])
    await read
    expect(store.transfers).toEqual([])
    expect(store.intents.map(entry => entry.intentId)).toEqual(['task'])
  })

  it('shares a transfer snapshot read and leaves state intact on refusal', async () => {
    const store = useIntentsStore()
    const finishes: ((value: unknown) => void)[] = []
    const client = new KernelClient({
      invoke: () => new Promise((resolve) => { finishes.push(resolve) }),
      listen: async () => () => {}
    })
    const first = store.readTransfers(client)
    const second = store.readTransfers(client)
    expect(finishes).toHaveLength(1)
    finishes[0]!([
      transfer('new')
    ])
    await Promise.all([first, second])
    expect(store.transfers.map(entry => entry.transferId)).toEqual(['new'])
    const refused = store.readTransfers(client)
    finishes[1]!({ code: 'timeout', message: 'error.timeout', retryable: true })
    expect(await refused).toMatchObject({ ok: false })
    expect(store.transfers.map(entry => entry.transferId)).toEqual(['new'])
  })
})
