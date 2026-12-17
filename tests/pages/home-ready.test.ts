import { afterEach, expect, it, vi } from 'vitest'
import { effectScope, nextTick, ref } from 'vue'
import { observeHomeReady } from '@/composables/use-home-ready'

const emitTo = vi.hoisted(() => vi.fn().mockResolvedValue(undefined))
vi.mock('@tauri-apps/api/event', () => ({
  emitTo,
  listen: vi.fn()
}))

afterEach(() => vi.unstubAllGlobals())

it('reports one live dashboard after rendering and cancels abandoned frames', async () => {
  const frame = vi.fn(() => 1)
  const cancel = vi.fn()
  vi.stubGlobal('requestAnimationFrame', frame)
  vi.stubGlobal('cancelAnimationFrame', cancel)
  async function visit() {
    const loaded = ref(false)
    const scope = effectScope()
    scope.run(() => observeHomeReady(loaded))
    loaded.value = true
    await nextTick()
    return scope
  }

  const browser = await visit()
  browser.stop()
  expect(frame).not.toHaveBeenCalled()
  vi.stubGlobal('__TAURI_INTERNALS__', {})
  const abandoned = await visit()
  abandoned.stop()
  expect(cancel).toHaveBeenCalledWith(1)
  const home = await visit()
  expect(emitTo).not.toHaveBeenCalled()
  expect(frame).toHaveBeenCalledTimes(2)
  const render = vi.mocked(requestAnimationFrame).mock.calls[1]![0]
  render(16)
  expect(emitTo).toHaveBeenCalledWith({ kind: 'App' }, 'synra-home-ready')
  home.stop()
  const revisit = await visit()
  revisit.stop()
  expect(frame).toHaveBeenCalledTimes(2)
})
