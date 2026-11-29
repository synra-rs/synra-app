// @vitest-environment jsdom
import { DOMWrapper, flushPromises, mount } from '@vue/test-utils'
import { Drawer, Modal } from 'ant-design-vue'
import { expect, it, vi } from 'vitest'
import { dismissActiveDialog } from '@/stores/dialogs'
import { finishDialogExit } from '../../components/dialog-motion.testkit'
import { DebugConsole } from './overlay-terminal.testkit'
import { answer, click, clickBody, messages, mountPage, PluginDetail, PluginRow } from './workflow.testkit'

const PluginSync = (await import('@/components/plugins/plugin-sync.vue')).default

function syncPanel(): HTMLElement {
  return [
    ...document.querySelectorAll<HTMLElement>('.ant-modal')
  ]
    .find(panel => panel.textContent?.includes(messages.plugins.sync.title('Reader')))!
}

it('returns straight to the list on Android back while a row sync is loading', async () => {
  const plan = vi.fn(() => new Promise(() => {}))
  answer({ plugins_sync_plan: plan })
  const { wrapper, router } = await mountPage()
  const row = wrapper.getComponent(PluginRow)
  await row.get(`button[aria-label="${messages.plugins.workflow.more}"]`).trigger('click')
  await clickBody(messages.plugins.syncAction, 'menuitem')

  const modal = wrapper.getComponent(PluginSync).getComponent(Modal)
  expect(plan).toHaveBeenCalledOnce()
  expect(modal.props('open')).toBe(true)
  expect(dismissActiveDialog()).toBe(true)
  await flushPromises()

  expect(modal.props('open')).toBe(false)
  expect(dismissActiveDialog()).toBe(true)
  await finishDialogExit(wrapper.getComponent(PluginSync))
  expect(dismissActiveDialog()).toBe(false)
  expect(wrapper.findComponent(PluginDetail).exists()).toBe(false)
  expect(router.currentRoute.value.fullPath).toBe('/plugins')
})

async function openSync() {
  answer({
    plugins_sync_plan: {
      pluginId: '@acme/reader',
      targets: [
        {
          deviceId: 'android',
          displayName: 'Android',
          online: true,
          needsArtifact: true
        }
      ]
    }
  })
  const page = await mountPage('/plugins?plugin=%40acme%2Freader')
  const detail = page.wrapper.getComponent(PluginDetail)
  await click(detail, messages.plugins.workflow.more)
  await clickBody(messages.plugins.syncAction, 'menuitem')
  const sync = page.wrapper.getComponent(PluginSync)
  return { ...page, detail, sync }
}

it('keeps sync outside the suspended detail and restores that same detail after close', async () => {
  const { detail, sync } = await openSync()
  expect(detail.getComponent(Drawer).props('open')).toBe(false)
  expect(sync.getComponent(Modal).props('open')).toBe(true)
  const panel = syncPanel()
  expect(panel.closest('.ant-drawer')).toBeNull()
  expect(new DOMWrapper(panel).isVisible()).toBe(true)
  await click(sync, messages.plugins.sync.close)
  expect(detail.getComponent(Drawer).props('open')).toBe(false)
  await finishDialogExit(sync)
  expect(detail.getComponent(Drawer).props('open')).toBe(true)
  await click(detail, messages.plugins.workflow.more)
  await clickBody(messages.plugins.syncAction, 'menuitem')
  expect(sync.getComponent(Modal).props('open')).toBe(true)
  expect(new DOMWrapper(syncPanel()).isVisible()).toBe(true)
})

it('opens the console during sync and restores the pending workflow when it closes', async () => {
  const { sync } = await openSync()
  const debug = mount(DebugConsole, { attachTo: document.body })
  try {
    const bubble = [
      ...document.querySelectorAll<HTMLButtonElement>('button')
    ].find(button => button.getAttribute('aria-label') === messages.debug.open)!
    bubble.click()
    await flushPromises()
    const layer = document.querySelector('.debug-layer')!
    expect(layer.getAttribute('aria-hidden')).toBe('false')
    expect(sync.getComponent(Modal).props('open')).toBe(false)
    layer.querySelector<HTMLElement>('.debug-scrim')!.click()
    await flushPromises()
    expect(sync.getComponent(Modal).props('open')).toBe(true)
    expect(new DOMWrapper(syncPanel()).isVisible()).toBe(true)
  }
  finally {
    debug.unmount()
  }
})

it('releases a sync when its detail is removed and can open a different drawer afterwards', async () => {
  const { wrapper, router } = await openSync()
  await router.replace('/plugins')
  await flushPromises()
  expect(wrapper.findComponent(PluginSync).exists()).toBe(false)
  await wrapper.get('[data-testid="plugins-more"]').trigger('click')
  await clickBody(messages.plugins.publishers.manage(0), 'menuitem')
  await vi.waitFor(() => {
    expect(document.querySelector('.ant-modal-title')?.textContent).toContain(messages.plugins.publishers.title)
    expect(new DOMWrapper(document.querySelector('.ant-modal-body')!).isVisible()).toBe(true)
  })
})
