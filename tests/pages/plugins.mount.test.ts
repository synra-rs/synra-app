// @vitest-environment jsdom
import { flushPromises } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import { answer, card, click, clickBody, ErrorNotice, messages, mocks, mountPage, PluginDetail, PluginRow, usePluginsStore } from './plugins/workflow.testkit'

describe('the plugin workspace', () => {
  it('renders several compact summaries without loading every detail', async () => {
    answer({
      plugins_list: Array.from({ length: 5 }, (_, index) => card({ pluginId: `@acme/${index}`, title: `Reader ${index}` }))
    })
    const { wrapper } = await mountPage()
    expect(wrapper.findAllComponents(PluginRow)).toHaveLength(5)
    expect(wrapper.findComponent(PluginDetail).exists()).toBe(false)
    expect(mocks.call.mock.calls.map(([name]) => name)).toEqual(['plugins_list', 'plugins_publishers'])
  })
  it('opens an installed plugin from its row without showing the missing target notice', async () => {
    const { wrapper } = await mountPage()
    await wrapper.getComponent(PluginRow).get('button[aria-haspopup="dialog"]').trigger('click')
    await flushPromises()
    expect(wrapper.getComponent(PluginDetail).props('plugin').pluginId).toBe('@acme/reader')
    expect(wrapper.find('[data-testid="plugin-target"]').exists()).toBe(false)
  })
  it('opens a deep link without erasing the installed filter and returns focus', async () => {
    const { wrapper, router } = await mountPage()
    const filter = wrapper.get(`input[placeholder="${messages.plugins.filterPlaceholder}"]`)
    await filter.setValue('no-match')
    await router.replace('/plugins?plugin=%40acme%2Freader&other=keep')
    await flushPromises()
    expect(document.querySelector('.app-dialog[open] .app-dialog__title')?.textContent).toContain('Reader')
    await wrapper.getComponent(PluginDetail).vm.$emit('close')
    await flushPromises()
    expect(router.currentRoute.value.query).toEqual({ other: 'keep' })
    expect((filter.element as HTMLInputElement).value).toBe('no-match')
    expect(document.activeElement).toBe(filter.element)
  })
  it('shows a missing object without substituting a different plugin', async () => {
    const { wrapper } = await mountPage('/plugins?plugin=missing')
    expect(wrapper.text()).toContain(messages.plugins.notFound('missing'))
    expect(wrapper.findComponent(PluginDetail).exists()).toBe(false)
  })
  it('keeps a failed switch beside the plugin that owns it', async () => {
    answer({
      plugins_disable: () => ({
        ok: false,
        error: { code: 'unavailable', message: 'error.unavailable' }
      })
    })
    const { wrapper } = await mountPage()
    const row = wrapper.getComponent(PluginRow)
    const control = row.get<HTMLInputElement>('input[role="switch"]')
    await control.setValue(false)
    await flushPromises()
    expect(row.getComponent(ErrorNotice).props('code')).toBe('unavailable')
    expect(control.element.checked).toBe(true)
  })
  it('opens only enabled plugins that have a usable interface', async () => {
    answer({
      plugin_ui_open: null,
      plugins_list: [
        card(),
        card({ pluginId: '@acme/headless', title: 'Headless', hasUi: false }),
        card({
          pluginId: '@acme/disabled',
          title: 'Disabled',
          enabled: false,
          state: 'disabled'
        }),
        card({ pluginId: '@acme/unconfirmed', title: 'Unconfirmed', state: 'awaiting_consent' })
      ]
    })
    const { wrapper } = await mountPage()
    await click(wrapper.getComponent(PluginRow), messages.plugins.openAction)
    expect(mocks.call).toHaveBeenCalledWith('plugin_ui_open', { pluginId: '@acme/reader' })
    const [, headless, disabled, unconfirmed] = wrapper.findAllComponents(PluginRow)
    for (const row of [headless, disabled, unconfirmed])
      expect(row!.find(`button[aria-label="${messages.plugins.openLabel(row!.props('plugin').title)}"]`).exists()).toBe(false)
    expect(disabled!.find('input[role="switch"]').exists()).toBe(true)
    expect(unconfirmed!.find('input[role="switch"]').exists()).toBe(false)
  })
  it('draws updates delivered by events without background update checks', async () => {
    await mountPage('/plugins?plugin=%40acme%2Freader')
    usePluginsStore().upsert(card({
      update: {
        pluginId: '@acme/reader',
        version: '2.0.0',
        needsNewConsent: true,
        addedCapabilities: ['fs:read']
      },
      stateReason: 'Paused by the host'
    }))
    await flushPromises()
    const detail = document.querySelector('.app-dialog[open] .app-dialog__body')!
    expect(detail.textContent).toContain('2.0.0')
    expect(detail.textContent).toContain('fs:read')
    expect(detail.textContent).toContain('Paused by the host')
    expect(mocks.call.mock.calls.some(([name]) => name === 'plugins_check_update')).toBe(false)
  })
  it('supports arrow keys in a row menu and returns focus on Escape', async () => {
    const { wrapper } = await mountPage()
    const row = wrapper.getComponent(PluginRow)
    const trigger = row.get<HTMLButtonElement>('button[aria-haspopup="menu"]')
    trigger.element.focus()
    await trigger.trigger('keydown', { key: 'ArrowDown' })
    const items = row.findAll('[role="menuitem"]')
    expect(document.activeElement).toBe(items[0]?.element)
    await items[0]?.trigger('keydown', { key: 'ArrowDown' })
    expect(document.activeElement).toBe(items[1]?.element)
    await items[1]?.trigger('keydown', { key: 'Escape' })
    expect(trigger.attributes('aria-expanded')).toBe('false')
    expect(document.activeElement).toBe(trigger.element)
  })
  it('checks and clears a no longer available update through the action menu', async () => {
    const { wrapper } = await mountPage('/plugins?plugin=%40acme%2Freader')
    await click(wrapper, messages.plugins.workflow.more)
    await clickBody(messages.plugins.checkUpdates, 'menuitem')
    expect(mocks.call).toHaveBeenCalledWith('plugins_check_update', { pluginId: '@acme/reader' })
    expect(usePluginsStore().plugin('@acme/reader')?.update).toBeUndefined()
  })
  it('shows a failed list read as an error', async () => {
    answer({
      plugins_list: () => ({
        ok: false,
        error: { code: 'unavailable', message: 'error.unavailable' }
      })
    })
    const { wrapper } = await mountPage('/plugins?plugin=%40acme%2Freader')
    expect(wrapper.getComponent(ErrorNotice).props('code')).toBe('unavailable')
    expect(wrapper.find('[data-testid="plugin-target"]').exists()).toBe(false)
    expect(wrapper.text()).not.toContain(messages.plugins.empty)

    answer({ plugins_list: [] })
    await click(wrapper, messages.actions.retry)
    expect(wrapper.findComponent(ErrorNotice).exists()).toBe(false)
    expect(wrapper.text()).toContain(messages.plugins.empty)
    await click(wrapper, messages.plugins.categories.discover)
    expect(document.activeElement?.getAttribute('aria-label')).toBe(messages.plugins.catalog.placeholder)
  })
})
