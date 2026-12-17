// @vitest-environment jsdom
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { afterEach, expect, it, vi } from 'vitest'
import { createMemoryHistory, createRouter } from 'vue-router'
import App from '@/App.vue'
import { setLocalePreference } from '@/app/locale'
import AppNavigation from '@/components/AppNavigation.vue'
import { IDENTITY } from '@/ipc/fake-kernel-fixtures'
import { messages } from '@/messages'
import { useDevicesStore } from '@/stores/devices'
import { useSettingsStore } from '@/stores/settings'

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

it('restores language before visiting settings and updates navigation, document and controls together', async () => {
  window.matchMedia = vi.fn().mockReturnValue({
    matches: true,
    addEventListener() {},
    removeEventListener() {},
    addListener() {},
    removeListener() {}
  })
  globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} }
  call.mockImplementation(async (command: string) => {
    if (command === 'config_get') {
      return {
        ok: true,
        value: {
          values: { 'ui.locale': 'zh-CN' },
          overridden: ['ui.locale']
        }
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
        component: { template: '<div />' }
      }
    ]
  })
  await router.push('/')
  const wrapper = mount(App, {
    global: {
      plugins: [pinia, router],
      stubs: {
        CrashNotice: true,
        NoticeHost: true,
        TransferPrompt: true,
        RouterView: true
      }
    }
  })
  try {
    await flushPromises()
    expect(call).toHaveBeenCalledWith('config_get')
    expect(wrapper.text()).toContain('首页')
    expect(wrapper.text()).toContain('设置')
    expect(document.documentElement.lang).toBe('zh-CN')

    useSettingsStore(pinia).apply({
      type: 'configUpdated',
      payload: {
        values: { 'ui.locale': 'en' },
        overridden: ['ui.locale']
      }
    })
    await flushPromises()
    expect(wrapper.text()).toContain('Home')
    expect(wrapper.text()).toContain('Settings')
    expect(document.documentElement.lang).toBe('en')
  }
  finally {
    wrapper.unmount()
  }
})

it('renders only the four page destinations in mobile navigation', async () => {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      {
        path: '/',
        component: { template: '<div />' }
      }
    ]
  })
  await router.push('/')
  const wrapper = mount(AppNavigation, {
    props: { rail: false, bottom: true },
    global: {
      plugins: [router]
    }
  })
  try {
    expect(wrapper.findAll('nav a')).toHaveLength(4)
    expect(wrapper.findAll('nav a[aria-current="page"]')).toHaveLength(1)
    expect(wrapper.find('[data-testid="search-entry"]').exists()).toBe(false)
  }
  finally {
    wrapper.unmount()
  }
})

it('names the page menu, so its four links are not offered from nowhere', async () => {
  window.matchMedia = vi.fn().mockReturnValue({
    matches: true,
    addEventListener() {},
    removeEventListener() {},
    addListener() {},
    removeListener() {}
  })
  globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} }
  call.mockImplementation(async (command: string) => {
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
        component: { template: '<div />' }
      }
    ]
  })
  await router.push('/')
  const wrapper = mount(App, {
    global: {
      plugins: [pinia, router],
      stubs: {
        CrashNotice: true,
        NoticeHost: true,
        TransferPrompt: true,
        RouterView: true
      }
    }
  })
  try {
    await flushPromises()
    const menu = wrapper.find('nav')
    expect(menu.exists(), 'the page navigation is missing').toBe(true)
    expect(menu?.attributes('aria-label')).toBe(messages.app.navigation)
  }
  finally {
    wrapper.unmount()
  }
})
it('still names the device when the sidebar is a rail', async () => {
  globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} }
  const pinia = createPinia()
  useDevicesStore(pinia).applySnapshot({ identity: IDENTITY, devices: [] })
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      {
        path: '/',
        component: { template: '<div />' }
      }
    ]
  })
  await router.push('/')
  const wrapper = mount(AppNavigation, {
    props: { rail: true },
    global: {
      plugins: [pinia, router]
    }
  })
  try {
    await flushPromises()
    // The rail is the state where the name is gone from the text.
    expect(wrapper.text()).not.toContain(IDENTITY.displayName)
    const avatar = wrapper.find('.app-navigation__device[role="img"]')
    expect(avatar.exists(), 'the device avatar is missing').toBe(true)
    expect(avatar.attributes('aria-label'), 'the rail avatar names nothing').toBe(IDENTITY.displayName)
    expect(avatar.attributes('title'), 'no hover name either').toBe(IDENTITY.displayName)
  }
  finally {
    wrapper.unmount()
  }
})
