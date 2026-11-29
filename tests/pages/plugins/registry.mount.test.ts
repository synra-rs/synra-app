// @vitest-environment jsdom
import { flushPromises } from '@vue/test-utils'
import { expect, it } from 'vitest'
import { setLocalePreference } from '@/app/locale'
import { useSettingsStore } from '@/stores/settings'
import { registryFixture } from '../../ipc/registry-fixture'
import { answer, click, ErrorNotice, messages, mocks, mountPage, RegistryDiscover, RegistryInstallDialog } from './workflow.testkit'

const item = {
  pluginId: '@acme/article-reader',
  title: 'Article reader',
  publisher: '@acme',
  version: '1.0',
  capabilityCount: 1,
  installed: false
}
const preview = {
  ...item,
  hasUi: true,
  headless: false,
  capabilities: ['fs:read']
}
async function discover() {
  const page = await mountPage()
  const tabs = page.wrapper.get('[data-testid="plugin-category"]')
  const tab = tabs.findAll('[role="tab"]').find(tab => tab.text() === messages.plugins.categories.discover)!
  await tab.trigger('click')
  await flushPromises()
  expect(tab.attributes('aria-selected')).toBe('true')
  return {
    ...page,
    discover: page.wrapper.getComponent(RegistryDiscover)
  }
}
it('submits registry queries explicitly and opens the result without another id field', async () => {
  answer({
    plugins_catalog_search: [item],
    plugins_preview: preview
  })
  const { discover: view } = await discover()
  expect(mocks.call.mock.calls.some(([name]) => name === 'plugins_catalog_search')).toBe(false)
  await view.get('input').setValue('article')
  await click(view, messages.plugins.catalog.action)
  expect(mocks.call).toHaveBeenCalledWith('plugins_catalog_search', {
    query: { query: 'article', offset: 0, sort: 'relevance' }
  })
  await click(view, messages.plugins.workflow.details)
  expect(mocks.call).toHaveBeenCalledWith('plugins_preview', { pluginId: item.pluginId })
  expect(document.querySelector('.ant-drawer-open')?.textContent).toContain(item.title)
})
it('discards a pending search when a configuration event changes the registry', async () => {
  const settings = useSettingsStore()
  const source = 'plugins.registry'
  settings.applySnapshot({
    values: { [source]: 'https://old.example' },
    overridden: [source]
  })
  let finish!: (value: unknown) => void
  const pending = new Promise(resolve => finish = resolve)
  const fresh = { ...item, pluginId: '@acme/current-reader', title: 'Current reader' }
  answer({
    plugins_catalog_search: () => settings.value(source) === 'https://old.example'
      ? pending
      : {
          ok: true,
          value: [fresh]
        }
  })
  const { discover: view } = await discover()
  await view.get('input').setValue('reader')
  await click(view, messages.plugins.catalog.action)

  settings.apply({
    type: 'configUpdated',
    payload: {
      values: { [source]: 'https://current.example' },
      overridden: [source]
    }
  })
  finish({
    ok: true,
    value: [item]
  })
  await flushPromises()
  expect(view.findAll('article')).toHaveLength(0)

  await click(view, messages.plugins.catalog.action)
  expect(view.get('article').text()).toContain(fresh.pluginId)
  expect(mocks.call.mock.calls.filter(([command]) => command === 'plugins_catalog_search')).toHaveLength(2)
})
it('keeps a preview after failed installation and sends only one pending install', async () => {
  let finish!: (value: unknown) => void
  answer({
    plugins_catalog_search: [item],
    plugins_preview: preview,
    plugins_install: () => new Promise(resolve => finish = resolve)
  })
  const { discover: view } = await discover()
  await view.get('input').setValue(item.pluginId)
  await click(view, messages.plugins.catalog.action)
  await click(view, messages.plugins.workflow.details)
  const dialog = view.getComponent(RegistryInstallDialog)
  await click(dialog, messages.plugins.installAction)
  await click(dialog, messages.plugins.installAction)
  expect(mocks.call.mock.calls.filter(([name]) => name === 'plugins_install')).toHaveLength(1)
  finish({ ok: false, error: registryFixture.network })
  await flushPromises()
  expect(document.querySelector('.ant-drawer-open')?.textContent).toContain(item.title)
  expect(dialog.getComponent(ErrorNotice).props('code')).toBe('timeout')
})
it.each(['en', 'zh-CN'] as const)('offers registry settings in %s for an unconfigured source', async (locale) => {
  setLocalePreference(locale)
  answer({
    plugins_catalog_search: () => ({
      ok: false,
      error: { ...registryFixture.notConfigured, message: 'future.translation' }
    })
  })
  const { discover: view, router } = await discover()
  await view.get('input').setValue('reader')
  await click(view, messages.plugins.catalog.action)
  await click(view, messages.actions.openSettings)
  expect(router.currentRoute.value.query).toEqual({ category: 'plugins', from: 'discover', q: 'reader' })
})
it('offers setup before submitting when the current configuration has no registry', async () => {
  useSettingsStore().applySnapshot({ values: {}, overridden: [] })
  const { discover: view } = await discover()
  await view.get('input').setValue('reader')
  await view.get('input').trigger('keydown', { key: 'Enter' })
  expect(view.text()).toContain(messages.plugins.workflow.registryMissing)
  expect(mocks.call.mock.calls.some(([name]) => name === 'plugins_catalog_search')).toBe(false)
})
it('offers a real preview by ID when the configured source has no search endpoint', async () => {
  answer({
    plugins_catalog_search: () => ({ ok: false, error: registryFixture.searchUnsupported }),
    plugins_preview: preview
  })
  const { discover: view } = await discover()
  await view.get('input').setValue(item.pluginId)
  await click(view, messages.plugins.catalog.action)
  expect(view.text()).toContain(messages.plugins.workflow.registrySearchUnsupported)
  expect(view.text()).not.toContain(messages.plugins.workflow.registryMissing)
  await click(view, messages.plugins.workflow.previewPluginId)
  expect(mocks.call).toHaveBeenCalledWith('plugins_preview', { pluginId: item.pluginId })
  expect(document.querySelector('.ant-drawer-open')?.textContent).toContain(item.title)
})
it('shows a malformed mirror as a configuration error with its source position', async () => {
  answer({
    plugins_catalog_search: () => ({ ok: false, error: registryFixture.invalidConfiguration })
  })
  const { discover: view } = await discover()
  await view.get('input').setValue('reader')
  await click(view, messages.plugins.catalog.action)
  expect(view.text()).toContain('plugins.registry[1]')
  expect(view.getComponent(ErrorNotice).props('code')).toBe('invalid_argument')
  expect(view.text()).not.toContain(messages.plugins.workflow.registryMissing)
})
it('keeps composing Enter in the search field', async () => {
  const { discover: view } = await discover()
  await view.get('input').setValue('reader')
  await view.get('input').trigger('keydown', { key: 'Enter', isComposing: true })
  expect(mocks.call.mock.calls.some(([name]) => name === 'plugins_catalog_search')).toBe(false)
})
