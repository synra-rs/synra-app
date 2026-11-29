// @vitest-environment jsdom
import { flushPromises, mount } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'
import { PLUGINS } from '@/ipc/fake-kernel-fixtures'
import { useFavoritePluginsStore } from '@/stores/favorite-plugins'
import { answer, describe, DEVICES, expect, HomePage, IDENTITY, it, messages, mocks, useDevicesStore } from './index.testkit'

async function mountHome() {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', component: HomePage },
      { path: '/devices', component: HomePage },
      { path: '/plugins', component: HomePage }
    ]
  })
  await router.push('/')
  const wrapper = mount(HomePage, {
    global: {
      plugins: [router]
    }
  })
  await flushPromises()
  return wrapper
}

describe('the home workspace', () => {
  it('advances from pairing to installation as the live device snapshot changes', async () => {
    const devices = useDevicesStore()
    devices.applySnapshot({ identity: IDENTITY, devices: [] })
    answer({ intent_list: [], plugins_list: [] })
    const wrapper = await mountHome()
    try {
      const nextStep = wrapper.get('[data-testid="workspace-next-step"]')
      expect(nextStep.get('a').attributes('href')).toBe('/devices')
      devices.applySnapshot({ identity: IDENTITY, devices: DEVICES })
      await flushPromises()
      expect(wrapper.get('[data-testid="workspace-next-step"] a').attributes('href')).toBe('/plugins')
    }
    finally {
      wrapper.unmount()
    }
  })

  it('opens a favorited plugin from home and removes it on request', async () => {
    const plugin = { ...PLUGINS[0]!, hasUi: true }
    window.localStorage.setItem('synra.favoritePlugins', JSON.stringify([plugin.pluginId]))
    answer({
      intent_list: [],
      plugins_list: [plugin],
      plugin_ui_open: null
    })
    const wrapper = await mountHome()
    try {
      const favorites = wrapper.get('[data-testid="favorite-plugins"]')
      expect(favorites.text()).toContain(plugin.title)
      await favorites.get(`button[aria-label="${messages.plugins.openLabel(plugin.title)}"]`).trigger('click')
      expect(mocks.call).toHaveBeenCalledWith('plugin_ui_open', { pluginId: plugin.pluginId })
      await favorites.get(`button[aria-label="${messages.home.workspace.unfavorite(plugin.title)}"]`).trigger('click')
      expect(useFavoritePluginsStore().ids).toEqual([])
      expect(window.localStorage.getItem('synra.favoritePlugins')).toBe('[]')
    }
    finally {
      wrapper.unmount()
      window.localStorage.removeItem('synra.favoritePlugins')
    }
  })

  it('submits the selected action when one plugin offers two choices', async () => {
    const pluginId = '@acme/notes'
    const candidate = {
      pluginId,
      title: 'Preview',
      deviceId: IDENTITY.deviceId,
      online: true
    }
    answer({
      intent_list: [
        {
          intentId: 'choose-action',
          state: 'choosing',
          prompt: {
            message: 'intent.choosePlugin',
            options: ['preview', 'open']
          },
          candidates: [
            candidate,
            { ...candidate, title: 'Open' }
          ],
          startedAtMs: 1
        }
      ],
      intent_decide: null
    })
    const wrapper = await mountHome()
    try {
      const choices = wrapper.findAll('button').filter(button => button.text() === messages.home.received.selectPlugin)
      expect(choices).toHaveLength(2)
      await choices[1]!.trigger('click')
      await flushPromises()
      expect(mocks.call).toHaveBeenCalledWith('intent_decide', {
        intentId: 'choose-action',
        decision: { decision: 'choosePlugin', pluginId, action: 'open' }
      })
    }
    finally {
      wrapper.unmount()
    }
  })
})
