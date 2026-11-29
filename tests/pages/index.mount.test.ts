import { flushPromises, mount } from '@vue/test-utils'
// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest'
import { setLocalePreference } from '@/app/locale'
import { PLUGINS } from '@/ipc/fake-kernel-fixtures'
import { answer, DEVICES, HomePage, IDENTITY, INTENT, messages, mocks, router, useDevicesStore } from './index.testkit'

describe('the home page', () => {
  it.each(['en', 'zh-CN'])('shows activity data without built-in feature launchers in %s', async (language) => {
    setLocalePreference(language)
    answer({
      intent_list: [INTENT],
      plugins_list: PLUGINS
    })
    const wrapper = mount(HomePage, {
      global: {
        plugins: [
          router()
        ]
      }
    })
    try {
      await flushPromises()
      expect(wrapper.text()).toContain(messages.home.received.title)
      expect(wrapper.text()).toContain(messages.home.received.states.succeeded)
      expect(wrapper.text()).toContain(PLUGINS[0]!.title)
      expect(wrapper.get('time').attributes('datetime')).toBe(new Date(INTENT.startedAtMs).toISOString())
      expect(wrapper.text()).not.toContain('01HQ00000000000000000TRACE1')
      const details = wrapper.findAll('button').find(button => button.text() === messages.home.received.details)
      expect(details).toBeDefined()
      await details!.trigger('click')
      await flushPromises()
      expect(document.querySelector('.ant-drawer-open')?.textContent).toContain('01HQ00000000000000000TRACE1')
      expect(document.querySelector('.ant-drawer-open')?.textContent).toContain(INTENT.pluginId)
      const labels = wrapper.findAll('button').map(button => button.text())
      for (const retired of [
        'Share',
        'Share clipboard',
        '分享',
        '分享剪贴板'
      ])
        expect(labels).not.toContain(retired)
      expect(wrapper.findComponent({ name: 'AInput' }).exists()).toBe(false)
      expect(mocks.call.mock.calls.every(([command]) => [
        'intent_list',
        'transfer_list',
        'transfer_received',
        'plugins_list'
      ].includes(command))).toBe(true)
    }
    finally {
      wrapper.unmount()
    }
  })
  it('asks for the intents when it is mounted', async () => {
    answer({ intent_list: [] })
    const wrapper = mount(HomePage, {
      global: {
        plugins: [
          router()
        ]
      }
    })
    await flushPromises()
    expect(mocks.call).toHaveBeenCalledWith('intent_list')
    wrapper.unmount()
  })
  it('keeps the activity visible and offers a retry when the inbox read fails', async () => {
    answer({
      intent_list: [
        INTENT
      ]
    })
    const healthy = mocks.call.getMockImplementation()!
    mocks.call.mockImplementation(async (command: string) => command === 'transfer_received'
      ? {
          ok: false,
          error: {
            code: 'internal',
            message: 'error.bridgeFailed',
            retryable: true,
            params: { detail: 'Inbox read failed' }
          }
        }
      : healthy(command))
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const wrapper = mount(HomePage, {
      global: {
        plugins: [
          router()
        ]
      }
    })
    try {
      await flushPromises()
      expect(wrapper.get('[data-testid="error-detail"]').text()).toBe('Inbox read failed')
      expect(wrapper.text()).toContain('@synra-plugin/github')
      expect(warn).toHaveBeenCalledWith('Synra home transfer_received', 'internal', 'Inbox read failed')

      mocks.call.mockImplementation(healthy)
      await wrapper.get('[data-testid="error-actions"] button').trigger('click')
      await flushPromises()
      expect(wrapper.find('[data-testid="error-detail"]').exists()).toBe(false)
    }
    finally {
      wrapper.unmount()
      warn.mockRestore()
    }
  })
  it('shows the four facts a received file row owes', async () => {
    const receivedAtMs = Date.UTC(2026, 9, 30, 4, 5, 6)
    const path = 'C:\\Users\\someone\\AppData\\Roaming\\Synra\\inbox\\a-rather-long-folder-name\\notes.md'
    answer({
      intent_list: [],
      transfer_received: [
        {
          fileName: 'notes.md',
          path,
          bytes: 2048,
          receivedAtMs
        }
      ]
    })
    const wrapper = mount(HomePage, {
      global: {
        plugins: [
          router()
        ]
      }
    })
    await flushPromises()
    try {
      const text = wrapper.text()
      expect(text).toContain('notes.md')
      expect(text).toContain(path)
      expect(text).toContain('2.0 KiB')
      expect(text).toContain(messages.home.receivedFiles.receivedAt)
      expect(text).not.toContain(String(receivedAtMs))
      const shown = wrapper.findAll('span').find(span => span.text() === path)
      expect(shown, 'the full path is not rendered').toBeDefined()
      expect(shown!.classes()).not.toContain('truncate')
      expect(shown!.attributes('title')).toBe(path)
    }
    finally {
      wrapper.unmount()
    }
  })
  it('shows one empty state even when there are connected devices', async () => {
    useDevicesStore().applySnapshot({ identity: IDENTITY, devices: DEVICES })
    answer({ intent_list: [] })
    const wrapper = mount(HomePage)
    try {
      await flushPromises()
      expect(wrapper.getComponent({ name: 'AEmpty' }).props('description')).toBe(messages.home.empty)
      expect(wrapper.findAll('h2')).toHaveLength(0)
      expect(wrapper.find('header button').exists()).toBe(false)
      expect(wrapper.text()).not.toContain(DEVICES[0]!.displayName)
    }
    finally {
      wrapper.unmount()
    }
  })

  it('shows choices and failed tasks first followed by ongoing and finished tasks', async () => {
    answer({
      intent_list: [
        INTENT,
        {
          ...INTENT,
          intentId: 'pending',
          pluginId: 'Pending plugin',
          state: 'choosing'
        },
        {
          ...INTENT,
          intentId: 'failed',
          pluginId: 'Failed plugin',
          state: 'failed'
        },
        {
          ...INTENT,
          intentId: 'ongoing',
          pluginId: 'Running plugin',
          state: 'dispatching'
        }
      ]
    })
    const wrapper = mount(HomePage)
    try {
      await flushPromises()
      const tasks = wrapper.findAll('.ant-list-item').map(row => row.text())
      expect(tasks).toHaveLength(4)
      expect(tasks[0]).toContain('Pending plugin')
      expect(tasks[1]).toContain('Failed plugin')
      expect(tasks[2]).toContain('Running plugin')
      expect(tasks[3]).toContain(INTENT.pluginId)
    }
    finally {
      wrapper.unmount()
    }
  })
})
