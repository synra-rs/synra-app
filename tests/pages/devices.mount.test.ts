// @vitest-environment jsdom
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createMemoryHistory, createRouter } from 'vue-router'
import { setLocalePreference } from '@/app/locale'
import ErrorNotice from '@/components/ErrorNotice.vue'
import { DEVICES, IDENTITY } from '@/ipc/fake-kernel-fixtures'
import { messages } from '@/messages'
import DevicesPage from '@/pages/devices.vue'
import { useDevicesStore } from '@/stores/devices'
import { installBrowserApis } from '@/testing/browser'

const { call } = vi.hoisted(() => ({
  call: vi.fn()
}))
vi.mock('@/app/kernel', () => ({
  kernel: { call }
}))

async function mountDevices() {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/devices', component: DevicesPage },
      {
        path: '/settings',
        component: { template: '<div />' }
      }
    ]
  })
  await router.push('/devices')
  return mount(DevicesPage, {
    global: {
      plugins: [
        createPinia(),
        router
      ]
    }
  })
}

beforeEach(() => {
  installBrowserApis()
  setLocalePreference('en')
  call.mockReset()
})
afterEach(() => setLocalePreference('system'))

describe('devices page feedback', () => {
  it('distinguishes a delayed read, a failed read and a confirmed empty list after retry', async () => {
    let finishRead = (): void => {}
    call.mockImplementationOnce(() => new Promise((resolve) => {
      finishRead = () => resolve({
        ok: false,
        error: { code: 'unavailable', message: 'error.unavailable', retryable: true }
      })
    }))
    call.mockResolvedValue({
      ok: true,
      value: { identity: IDENTITY, devices: [] }
    })
    const wrapper = await mountDevices()
    try {
      expect(wrapper.text()).toContain(messages.devices.loading)
      expect(wrapper.text()).not.toContain(messages.devices.empty)
      finishRead()
      await flushPromises()
      expect(wrapper.getComponent(ErrorNotice).props('code')).toBe('unavailable')
      expect(wrapper.text()).not.toContain(messages.devices.empty)
      const retry = wrapper.findAll('button').find(button => button.text() === messages.devices.refresh)
      expect(retry).toBeDefined()
      await retry?.trigger('click')
      await flushPromises()
      expect(wrapper.findComponent(ErrorNotice).exists()).toBe(false)
      expect(wrapper.text()).toContain(messages.devices.empty)
      expect(wrapper.findAll('button').filter(button => button.text() === messages.devices.scan)).toHaveLength(1)
    }
    finally {
      wrapper.unmount()
    }
  })

  it('shows a fresh device while the scan is pending and keeps cached devices separate', async () => {
    const cached = DEVICES[0]!
    const nearby = { ...DEVICES[1]!, displayName: 'Study PC', online: true }
    let finish = (): void => {}
    let done = false
    call.mockImplementation(async (command: string) => {
      if (command === 'devices_scan_start') {
        return new Promise((resolve) => {
          finish = () => {
            done = true
            resolve({ ok: true, value: 'scan-early' })
          }
        })
      }
      return {
        ok: true,
        value: {
          identity: IDENTITY,
          devices: done
            ? [cached, nearby]
            : [cached]
        }
      }
    })
    const wrapper = await mountDevices()
    try {
      await flushPromises()
      expect(wrapper.text()).toContain(cached.displayName)
      expect(wrapper.text()).not.toContain(nearby.displayName)
      const scan = wrapper.findAll('button').find(button => button.text() === messages.devices.scan)!
      await scan.trigger('click')
      useDevicesStore().apply({ type: 'deviceCardUpdated', payload: nearby })
      await flushPromises()
      expect(done).toBe(false)
      expect(wrapper.text()).toContain(messages.devices.scanning)
      expect(wrapper.get('[aria-labelledby="device-group-nearby"]').text()).toContain(nearby.displayName)
      finish()
      await flushPromises()
      expect(wrapper.text()).not.toContain(messages.devices.scanEmpty)
      expect(wrapper.text().split(nearby.displayName)).toHaveLength(2)
    }
    finally {
      wrapper.unmount()
    }
  })

  it('explains an empty scan even when there are known devices', async () => {
    call.mockImplementation(async (command: string) => {
      if (command === 'devices_snapshot') {
        return {
          ok: true,
          value: { identity: IDENTITY, devices: DEVICES }
        }
      }
      if (command === 'devices_scan_start')
        return { ok: true, value: 'scan-123' }
      throw new Error(`Unexpected command: ${command}`)
    })
    const wrapper = await mountDevices()
    try {
      await flushPromises()
      const scan = wrapper.findAll('button').find(button => button.text() === messages.devices.scan)
      expect(scan).toBeDefined()
      await scan?.trigger('click')
      await flushPromises()
      expect(wrapper.text()).toContain(messages.devices.scanEmpty)
      expect(wrapper.text()).toContain(DEVICES[0]!.displayName)
      expect(wrapper.get('a').attributes('href')).toBe('/settings?category=diagnostics')
    }
    finally {
      wrapper.unmount()
    }
  })
})
