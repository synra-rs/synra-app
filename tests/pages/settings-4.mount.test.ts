import { flushPromises } from '@vue/test-utils'
// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { finishDialogExit } from '../components/dialog-motion.testkit'
import { answer, ErrorNotice, IDENTITY, messages, mocks, mountPage, openCategory, testRouter } from './settings.testkit'

describe('the settings page', () => {
  it('keeps a rejected draft in its own section and retries the same edit explicitly', async () => {
    answer({
      config_get: { values: {}, overridden: [] },
      identity_get: IDENTITY,
      config_set: null
    })
    const fallback = mocks.call.getMockImplementation()!
    let refused = true
    mocks.call.mockImplementation((command: string, args?: unknown) => command === 'config_set' && refused
      ? {
          ok: false,
          error: { code: 'invalidArgument', message: 'error.invalidArgument', retryable: false }
        }
      : fallback(command, args))
    const wrapper = await mountPage()
    try {
      await flushPromises()
      await openCategory(wrapper, 'plugins')
      await wrapper.get('#registry-0').setValue('https://draft.example')
      await wrapper.get('[data-testid="save-registry"]').trigger('click')
      await flushPromises()
      expect((wrapper.get('#registry-0').element as HTMLInputElement).value).toBe('https://draft.example')
      expect(wrapper.get('[data-testid="settings-plugins"]').findComponent(ErrorNotice).exists()).toBe(true)
      expect(wrapper.get('[data-testid="settings-general"]').findComponent(ErrorNotice).exists()).toBe(false)
      refused = false
      await wrapper.get('[data-testid="save-registry"]').trigger('click')
      await flushPromises()
      expect(wrapper.get('[data-testid="settings-plugins"]').findComponent(ErrorNotice).exists()).toBe(false)
      expect(wrapper.get('[data-testid="save-registry"]').attributes('disabled')).toBeDefined()
    }
    finally {
      wrapper.unmount()
    }
  })
  it('checks a submitted rename without writing it twice after a failed status read', async () => {
    answer({
      config_get: { values: {}, overridden: [] },
      identity_get: IDENTITY,
      identity_set_display_name: null
    })
    const fallback = mocks.call.getMockImplementation()!
    let reads = 0
    mocks.call.mockImplementation((command: string, args?: unknown) => {
      if (command === 'identity_get') {
        reads++
        if (reads === 2) {
          return {
            ok: false,
            error: { code: 'internal', message: 'error.internal', retryable: true }
          }
        }
        return {
          ok: true,
          value: reads > 2
            ? { ...IDENTITY, displayName: 'Desk' }
            : IDENTITY
        }
      }
      return fallback(command, args)
    })
    const wrapper = await mountPage()
    try {
      await flushPromises()
      await wrapper.findAll('button').find(button => button.text() === messages.settings.field.rename)!.trigger('click')
      await wrapper.get('#device-name').setValue('Desk')
      await wrapper.findAll('button').find(button => button.text() === messages.settings.field.save)!.trigger('click')
      await flushPromises()
      expect((wrapper.get('#device-name').element as HTMLInputElement).value).toBe('Desk')
      await wrapper.findAll('button').find(button => button.text() === messages.settings.edit.check)!.trigger('click')
      await flushPromises()
      expect(mocks.call.mock.calls.filter(([command]) => command === 'identity_set_display_name')).toHaveLength(1)
      expect(wrapper.find('#device-name').exists()).toBe(false)
      const { useDevicesStore } = await import('@/stores/devices')
      expect(useDevicesStore().identity?.displayName).toBe('Desk')
    }
    finally {
      wrapper.unmount()
    }
  })
  it('keeps editing when navigation is cancelled and only discards after an explicit decision', async () => {
    answer({
      config_get: { values: {}, overridden: [] },
      identity_get: IDENTITY
    })
    const wrapper = await mountPage()
    try {
      await flushPromises()
      await openCategory(wrapper, 'plugins')
      await wrapper.get('#registry-0').setValue('https://draft.example')
      const cancelled = testRouter().push('/')
      await flushPromises()
      const modal = document.querySelector('[role="dialog"][open]')
      const stay = [
        ...(modal?.querySelectorAll('button') ?? [])
      ].find(button => button.textContent?.trim() === messages.settings.edit.stay)
      expect(stay).toBeDefined()
      stay?.click()
      await flushPromises()
      await finishDialogExit(wrapper, messages.settings.edit.leaveTitle)
      await cancelled
      expect(testRouter().currentRoute.value.path).toBe('/settings')
      expect((wrapper.get('#registry-0').element as HTMLInputElement).value).toBe('https://draft.example')
      const leaving = testRouter().push('/')
      await flushPromises()
      const button = [
        ...document.querySelectorAll<HTMLButtonElement>('.app-dialog[open] .app-dialog__footer button')
      ].find(value => value.textContent === messages.settings.edit.discard)!
      button.click()
      await flushPromises()
      await finishDialogExit(wrapper, messages.settings.edit.leaveTitle)
      await leaving
      expect(testRouter().currentRoute.value.path).toBe('/')
      expect(mocks.call.mock.calls.some(([command]) => command === 'config_set')).toBe(false)
    }
    finally {
      wrapper.unmount()
    }
  })
  it('keeps the draft and route when saving before navigation fails', async () => {
    answer({
      config_get: { values: {}, overridden: [] },
      identity_get: IDENTITY
    })
    const wrapper = await mountPage()
    try {
      await flushPromises()
      await openCategory(wrapper, 'plugins')
      await wrapper.get('#registry-0').setValue('https://draft.example')
      const leaving = testRouter().push('/')
      await flushPromises()
      const button = [
        ...document.querySelectorAll<HTMLButtonElement>('.app-dialog[open] .app-dialog__footer button')
      ].find(value => value.textContent === messages.settings.edit.saveAll)!
      button.click()
      await flushPromises()
      await finishDialogExit(wrapper, messages.settings.edit.leaveTitle)
      await leaving
      await flushPromises()
      expect(testRouter().currentRoute.value.path).toBe('/settings')
      expect((wrapper.get('#registry-0').element as HTMLInputElement).value).toBe('https://draft.example')
      expect(wrapper.get('[data-testid="settings-plugins"]').findComponent(ErrorNotice).exists()).toBe(true)
    }
    finally {
      wrapper.unmount()
    }
  })
  it('does not submit a registry draft while an input method is composing', async () => {
    answer({
      config_get: { values: {}, overridden: [] },
      identity_get: IDENTITY,
      config_set: null
    })
    const wrapper = await mountPage()
    try {
      await flushPromises()
      await openCategory(wrapper, 'plugins')
      await wrapper.get('#registry-0').setValue('https://draft.example')
      await wrapper.get('#registry-0').trigger('keydown', { key: 'Enter', keyCode: 13, isComposing: true })
      await flushPromises()
      expect(mocks.call.mock.calls.some(([command]) => command === 'config_set')).toBe(false)
    }
    finally {
      wrapper.unmount()
    }
  })
  it('opens the section a query asked for', async () => {
    answer({
      identity_get: IDENTITY,
      config_get: { values: {}, overridden: [] }
    })
    const wrapper = await mountPage('/settings?category=diagnostics')
    try {
      await flushPromises()
      const tabs = wrapper.get('[data-testid="settings-category"]')
      expect(tabs.get<HTMLSelectElement>('.page-tabs__picker select').element.value).toBe('diagnostics')
    }
    finally {
      wrapper.unmount()
    }
  })
  it('ignores a query that names no section', async () => {
    answer({
      identity_get: IDENTITY,
      config_get: { values: {}, overridden: [] }
    })
    const wrapper = await mountPage('/settings?category=not-a-section')
    try {
      await flushPromises()
      const tabs = wrapper.get('[data-testid="settings-category"]')
      expect(tabs.get<HTMLSelectElement>('.page-tabs__picker select').element.value).toBe('general')
    }
    finally {
      wrapper.unmount()
    }
  })
})
