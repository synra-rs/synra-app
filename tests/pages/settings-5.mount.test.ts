import { flushPromises } from '@vue/test-utils'
// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { answer, diagnosticDrawer, IDENTITY, messages, mountPage, openDiagnostic, testRouter } from './settings.testkit'

describe('the settings page', () => {
  it('changes section when the query changes on the page already open', async () => {
    answer({
      identity_get: IDENTITY,
      config_get: { values: {}, overridden: [] }
    })
    const wrapper = await mountPage('/settings')
    try {
      await flushPromises()
      const tabs = wrapper.get('[data-testid="settings-category"]')
      expect(tabs.get<HTMLSelectElement>('.page-tabs__picker select').element.value).toBe('general')
      await testRouter().push('/settings?category=diagnostics')
      await flushPromises()
      expect(tabs.get<HTMLSelectElement>('.page-tabs__picker select').element.value).toBe('diagnostics')
    }
    finally {
      wrapper.unmount()
    }
  })
  it('names the log line count box', async () => {
    answer({
      config_get: { values: {}, overridden: [] },
      identity_get: IDENTITY
    })
    const wrapper = await mountPage()
    try {
      await flushPromises()
      await openDiagnostic(wrapper, messages.settings.diagnostics.export)
      const debug = diagnosticDrawer().get<HTMLInputElement>('input[aria-describedby="diagnostics-debug-detail"]')
      await debug.setValue(true)
      await flushPromises()
      expect(diagnosticDrawer().get('label[for="diagnostics-lines"]').text()).toBe(messages.settings.diagnostics.lines)
      expect(diagnosticDrawer().get('#diagnostics-lines').attributes('type')).toBe('number')
    }
    finally {
      wrapper.unmount()
    }
  })
})
