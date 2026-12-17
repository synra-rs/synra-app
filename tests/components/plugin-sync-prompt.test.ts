// @vitest-environment jsdom
import type { VueWrapper } from '@vue/test-utils'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import PluginSyncPrompt from '@/components/PluginSyncPrompt.vue'
import { dismissActiveDialog } from '@/stores/dialogs'
import { usePluginsStore } from '@/stores/plugins'
import { installBrowserApis } from '@/testing/browser'

const kernel = vi.hoisted(() => ({
  call: vi.fn(),
  subscribe: vi.fn()
}))
vi.mock('@/app/kernel', () => ({ kernel }))

const pluginId = '@acme/reader'
const deviceId = 'study'
const study = {
  deviceId,
  displayName: 'Study',
  online: true,
  needsArtifact: true
}
const other = { ...study, deviceId: 'other', displayName: 'Other' }
let receive: (value: unknown) => void
let wrapper: VueWrapper
const stop = vi.fn()

beforeEach(() => {
  installBrowserApis()
  setActivePinia(createPinia())
  usePluginsStore().upsert({
    pluginId,
    title: 'Reader',
    version: '1.0.0',
    dataPath: 'data/reader',
    publisher: '@acme',
    localSource: false,
    enabled: true,
    state: 'active',
    hasUi: true,
    hybrid: false,
    requested: ['device:list'],
    granted: ['device:list'],
    denied: []
  })
  kernel.subscribe.mockImplementation(async (_event, listener) => {
    receive = listener
    return stop
  })
  wrapper = mount(PluginSyncPrompt, { attachTo: document.body })
})

afterEach(() => {
  wrapper.unmount()
  expect(stop).toHaveBeenCalledOnce()
  vi.clearAllMocks()
})

async function prompt(online: boolean): Promise<HTMLButtonElement> {
  kernel.call.mockResolvedValueOnce({
    ok: true,
    value: {
      pluginId,
      targets: [
        { ...study, online },
        other
      ]
    }
  })
  receive({ pluginId, deviceId })
  await vi.waitFor(() => expect(document.querySelector('[data-sync-targets]')).toBeTruthy())
  expect(kernel.call).toHaveBeenCalledWith('plugins_sync_plan', { pluginId, deviceId })
  expect(document.body.textContent).toContain('Study')
  expect(document.body.textContent).not.toContain('Other')
  return document.querySelector<HTMLButtonElement>('dialog button[data-variant="primary"]')!
}

it('keeps the destination fixed and sends only after explicit confirmation', async () => {
  expect(kernel.subscribe).toHaveBeenCalledWith('synra-plugin-sync', expect.any(Function))
  const send = await prompt(true)
  receive({ pluginId, deviceId: other.deviceId })
  await flushPromises()
  expect(kernel.call).toHaveBeenCalledOnce()
  kernel.call.mockResolvedValueOnce({
    ok: true,
    value: { updated: 1, failures: [] }
  })
  send.click()
  await flushPromises()
  expect(kernel.call).toHaveBeenLastCalledWith('plugins_sync_run', {
    plan: {
      pluginId,
      targets: [study]
    }
  })
})

it('ignores malformed requests and allows cancelling an offline target without sending', async () => {
  receive(null)
  receive({ pluginId, deviceId: '' })
  receive({ pluginId: 'missing', deviceId })
  await flushPromises()
  expect(kernel.call).not.toHaveBeenCalled()
  const send = await prompt(false)
  expect(send.disabled).toBe(true)
  expect(dismissActiveDialog()).toBe(true)
  await flushPromises()
  expect(document.querySelector('dialog[open]')).toBeNull()
  expect(kernel.call).toHaveBeenCalledOnce()
})
