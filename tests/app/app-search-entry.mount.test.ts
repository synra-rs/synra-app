// @vitest-environment jsdom
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { afterEach, expect, it, vi } from 'vitest'
import { createMemoryHistory, createRouter } from 'vue-router'
import App from '@/App.vue'
import { setLocalePreference } from '@/app/locale'
import PageHeader from '@/components/PageHeader.vue'
import { IDENTITY } from '@/ipc/fake-kernel-fixtures'
import { messages } from '@/messages'
import { finishDialogExit } from '../components/dialog-motion.testkit'

const { call } = vi.hoisted(() => ({
  call: vi.fn()
}))
vi.mock('@/app/kernel', () => ({
  kernel: {
    call,
    subscribe: async () => () => undefined
  }
}))

afterEach(() => {
  setLocalePreference('system')
  vi.restoreAllMocks()
})

it.each([true, false])('opens search from both home and settings when wide=%s', async (wide) => {
  window.matchMedia = vi.fn().mockImplementation((query: string) => ({
    matches: query.startsWith('(min-width')
      ? wide
      : !wide,
    addEventListener() {},
    removeEventListener() {},
    addListener() {},
    removeListener() {}
  }))
  globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} }
  call.mockImplementation(async (command: string) => {
    if (command === 'plugins_list')
      return { ok: true, value: [] }
    if (command === 'config_get') {
      return {
        ok: true,
        value: { values: {}, overridden: [] }
      }
    }
    if (command === 'devices_snapshot') {
      return {
        ok: true,
        value: { identity: IDENTITY, devices: [], scanning: undefined }
      }
    }
    throw new Error(`Unexpected command: ${command}`)
  })
  const pinia = createPinia()
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      {
        path: '/',
        component: PageHeader,
        props: { title: 'Home' }
      },
      {
        path: '/settings',
        component: PageHeader,
        props: { title: 'Settings' }
      }
    ]
  })
  await router.push('/')
  const wrapper = mount(App, {
    attachTo: document.body,
    global: {
      plugins: [pinia, router],
      stubs: {
        CrashNotice: true,
        NoticeHost: true,
        TransferPrompt: true
      }
    }
  })
  try {
    await flushPromises()
    const entrySelector = `${wide ? 'nav' : 'main header'} [data-testid="search-entry"]`
    const entry = wrapper.get(entrySelector)
    expect(entry.attributes('aria-label')).toBe(messages.search.title)
    expect(entry.attributes('aria-keyshortcuts')).toContain('Control+K')
    await entry.trigger('click')
    await flushPromises()
    const search = document.querySelector('.search-palette [role="combobox"]')!
    expect(search).not.toBeNull()
    search.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    await flushPromises()
    await finishDialogExit(wrapper, messages.search.title)
    expect(document.activeElement).toBe(entry.element)
    wrapper.get('main').element.scrollTo = vi.fn()
    await router.push('/settings')
    expect(wrapper.findAll('[data-testid="search-entry"]')).toHaveLength(1)
    await wrapper.get(entrySelector).trigger('click')
    await flushPromises()
    expect(document.querySelector('.search-palette [role="combobox"]')).not.toBeNull()
  }
  finally {
    wrapper.unmount()
  }
})
