// @vitest-environment jsdom
import { flushPromises } from '@vue/test-utils'
import { expect, it, vi } from 'vitest'
import { messages, mountPalette, open, snapshot, text, type, usePluginsStore } from './search-palette.testkit'

const call = vi.hoisted(() => vi.fn())
vi.mock('@/app/kernel', () => ({
  kernel: { call }
}))

it('loads installed plugins on the first search without visiting the plugin page', async () => {
  let reply!: (value: unknown) => void
  call.mockImplementationOnce(() => new Promise((resolve) => {
    reply = resolve
  }))
  const { wrapper } = mountPalette()
  expect(usePluginsStore().hasSnapshot).toBe(false)
  expect(call).not.toHaveBeenCalled()

  await open(wrapper)
  await type('starter')
  expect(call).toHaveBeenCalledExactlyOnceWith('plugins_list')
  expect(text()).toContain(messages.search.loadingPlugins)
  expect(text()).not.toContain(messages.search.empty)

  reply({
    ok: true,
    value: [
      snapshot()
    ]
  })
  await flushPromises()
  expect(text()).toContain('Starter')

  await open(wrapper)
  expect(call).toHaveBeenCalledTimes(1)
})
