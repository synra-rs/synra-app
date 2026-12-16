// @vitest-environment jsdom
import { flushPromises } from '@vue/test-utils'
import { expect, it } from 'vitest'
import { useFavoritePluginsStore } from '@/stores/favorite-plugins'
import { finishDialogExit } from '../../components/dialog-motion.testkit'
import { activeDialog, answer, card, click, clickBody, ErrorNotice, messages, mocks, mountPage, PluginDetail, PluginReload, PluginRemoval, usePluginsStore } from './workflow.testkit'

async function removal() {
  const page = await mountPage('/plugins?plugin=%40acme%2Freader')
  await click(page.wrapper, messages.plugins.workflow.more)
  await clickBody(messages.plugins.removeAction, 'menuitem')
  return {
    ...page,
    dialog: page.wrapper.getComponent(PluginRemoval)
  }
}
it('opens routine update details when addedCapabilities is omitted', async () => {
  answer({
    plugins_list: [
      card({
        update: { pluginId: '@acme/reader', version: '2.0', needsNewConsent: false }
      })
    ]
  })
  await mountPage('/plugins?plugin=%40acme%2Freader')
  expect(document.body.textContent).toContain(messages.plugins.updateNoNewPermissions)
  expect(document.body.textContent).toContain('2.0')
})
it('confirms local reload above the same details drawer', async () => {
  answer({
    plugins_list: [
      card({ localSource: true })
    ],
    plugins_update: {
      pluginId: '@acme/reader',
      version: '1.0',
      enabled: false,
      warnings: []
    }
  })
  const { wrapper } = await mountPage('/plugins?plugin=%40acme%2Freader')
  await click(wrapper, messages.plugins.workflow.more)
  await clickBody(messages.plugins.workflow.reloadAction, 'menuitem')
  const dialog = wrapper.getComponent(PluginReload)
  const drawer = wrapper.getComponent(PluginDetail).getComponent({ name: 'AppDialog' })
  expect(drawer.props('open')).toBe(true)
  expect(dialog.getComponent({ name: 'AppDialog' }).props('open')).toBe(true)
  await activeDialog().get<HTMLInputElement>('input[type="checkbox"]').setValue(true)
  await click(dialog, messages.plugins.workflow.reloadAction)
  expect(mocks.call).toHaveBeenCalledWith('plugins_update', { pluginId: '@acme/reader', removeData: true })
  await finishDialogExit(dialog)
  expect(drawer.props('open')).toBe(true)
})
it('asks about data and resets the destructive choice after cancellation', async () => {
  const { wrapper, dialog } = await removal()
  const drawer = wrapper.getComponent(PluginDetail).getComponent({ name: 'AppDialog' })
  expect(drawer.props('open')).toBe(true)
  expect((activeDialog().get<HTMLInputElement>('input[type="checkbox"]').element).checked).toBe(false)
  await activeDialog().get<HTMLInputElement>('input[type="checkbox"]').setValue(true)
  await click(dialog, messages.plugins.workflow.cancel)
  await finishDialogExit(dialog)
  expect(drawer.props('open')).toBe(true)
  await click(wrapper, messages.plugins.workflow.more)
  await clickBody(messages.plugins.removeAction, 'menuitem')
  expect((activeDialog().get<HTMLInputElement>('input[type="checkbox"]').element).checked).toBe(false)
  expect(mocks.call.mock.calls.some(([command]) => command === 'plugins_uninstall')).toBe(false)
})
it('removes the selected plugin and returns to its list with data kept by default', async () => {
  answer({
    plugins_uninstall: { bytesFreed: 0, dataKept: true },
    plugins_list: [
      card()
    ]
  })
  const { dialog, router } = await removal()
  const favorites = useFavoritePluginsStore()
  favorites.toggle('@acme/reader')
  answer({
    plugins_uninstall: { bytesFreed: 0, dataKept: true },
    plugins_list: []
  })
  await click(dialog, messages.plugins.removeAction)
  expect(mocks.call).toHaveBeenCalledWith('plugins_uninstall', { pluginId: '@acme/reader', removeData: false })
  expect(usePluginsStore().plugin('@acme/reader')).toBeUndefined()
  expect(favorites.ids).not.toContain('@acme/reader')
  expect(window.localStorage.getItem('synra.favoritePlugins')).toBe('[]')
  await finishDialogExit(dialog)
  expect(router.currentRoute.value.query.plugin).toBeUndefined()
})
it('keeps a failed removal in its confirmation', async () => {
  answer({
    plugins_uninstall: () => ({
      ok: false,
      error: { code: 'unavailable', message: 'error.unavailable' }
    })
  })
  const { dialog } = await removal()
  const favorites = useFavoritePluginsStore()
  favorites.toggle('@acme/reader')
  await click(dialog, messages.plugins.removeAction)
  expect(dialog.getComponent(ErrorNotice).props('code')).toBe('unavailable')
  expect(favorites.ids).toContain('@acme/reader')
  favorites.remove('@acme/reader')
  expect(usePluginsStore().plugin('@acme/reader')).toBeDefined()
})
it('keeps the report from an update and its new permission request', async () => {
  answer({
    plugins_list: [
      card({
        update: {
          pluginId: '@acme/reader',
          version: '2.0',
          needsNewConsent: true,
          addedCapabilities: ['fs:read']
        }
      })
    ],
    plugins_update: {
      pluginId: '@acme/reader',
      version: '2.0',
      enabled: false,
      warnings: ['Review the changed permissions']
    }
  })
  const { wrapper } = await mountPage('/plugins?plugin=%40acme%2Freader')
  await click(wrapper, messages.plugins.workflow.more)
  await clickBody(messages.plugins.updateAction, 'menuitem')
  expect(wrapper.text()).toContain('2.0')
  expect(wrapper.text()).toContain('Review the changed permissions')
})
it('binds publisher trust to the full fingerprint and preserves failed decisions', async () => {
  const publisher = { publisherId: '@acme', fingerprint: 'full-fingerprint-from-the-kernel', trust: 'seen' }
  answer({
    plugins_publishers: [publisher],
    plugins_publisher_decide: () => ({
      ok: false,
      error: { code: 'invalid_argument', message: 'error.stale' }
    })
  })
  const { wrapper } = await mountPage()
  const publishers = wrapper.get('[data-testid="publishers-toggle"]')
  expect(publishers.attributes('aria-label')).toBe(messages.plugins.publishers.manage(1))
  await publishers.trigger('click')
  await flushPromises()
  await click(wrapper, messages.plugins.publishers.trust)
  expect(mocks.call).toHaveBeenCalledWith('plugins_publisher_decide', { publisherId: publisher.publisherId, fingerprint: publisher.fingerprint, trust: 'trusted' })
  await flushPromises()
  expect(document.body.textContent).toContain(publisher.fingerprint)
  expect(wrapper.findAllComponents(ErrorNotice).some(notice => notice.props('code') === 'invalid_argument')).toBe(true)
})
