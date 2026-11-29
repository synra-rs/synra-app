// @vitest-environment jsdom
import { flushPromises, mount } from '@vue/test-utils'
import { Drawer, Modal } from 'ant-design-vue'
import { createPinia } from 'pinia'
import { beforeEach, expect, it, vi } from 'vitest'
import AppDialog from '@/components/AppDialog.vue'
import DetailsButton from '@/components/DetailsButton.vue'
import { installBrowserApis } from '@/testing/browser'
import { finishDialogExit } from './dialog-motion.testkit'

beforeEach(installBrowserApis)

it('opens a centered desktop modal with the given width', async () => {
  const wrapper = mount(AppDialog, {
    props: { open: true, title: 'Install', width: 580 }
  })
  try {
    const modal = wrapper.getComponent(Modal)
    expect(modal.props('centered')).toBe(true)
    expect(modal.props('width')).toBe(580)
    expect(modal.props('closable')).toBe(true)
    expect(wrapper.findComponent(Drawer).exists()).toBe(false)
    modal.vm.$emit('cancel')
    await flushPromises()
    expect(wrapper.emitted('cancel')).toHaveLength(1)
  }
  finally {
    wrapper.unmount()
  }
})

it('dismisses from the drawer mask and retains the content through the exit', async () => {
  const wrapper = mount(DetailsButton, {
    global: {
      plugins: [
        createPinia()
      ]
    },
    props: { title: 'Task details' },
    slots: { default: '<p>Trace ID</p>' },
    attachTo: document.body
  })
  try {
    const trigger = wrapper.get('button[aria-haspopup="dialog"]')
    await trigger.trigger('click')
    await flushPromises()
    expect(wrapper.getComponent(Drawer).props('closable')).toBe(false)
    expect(wrapper.getComponent(Drawer).props('width')).toBe('min(520px, calc(100vw - 3rem))')
    expect(document.querySelector('.ant-drawer-close')).toBeNull()
    document.querySelector<HTMLElement>('.ant-drawer-mask')!.click()
    await flushPromises()
    expect(wrapper.getComponent(Drawer).props('open')).toBe(false)
    expect(document.querySelector('.ant-drawer-content')?.textContent).toContain('Trace ID')
    await finishDialogExit(wrapper)
    expect(wrapper.findComponent(Drawer).exists()).toBe(false)
    await trigger.trigger('click')
    expect(wrapper.getComponent(Drawer).props('open')).toBe(true)
  }
  finally {
    wrapper.unmount()
  }
})

it('uses a named bottom drawer and forwards its footer and dismiss rules on mobile', async () => {
  const matchMedia = window.matchMedia
  const mock = vi.spyOn(window, 'matchMedia').mockImplementation(query => ({
    ...matchMedia(query),
    matches: query.includes('pointer: coarse')
  }))
  const wrapper = mount(AppDialog, {
    props: {
      open: true,
      title: 'Install',
      height: 420,
      closable: false,
      maskClosable: false,
      keyboard: false
    },
    slots: { footer: '<button type="button">Install package</button>' },
    attachTo: document.body
  })
  try {
    await flushPromises()
    const drawer = wrapper.getComponent(Drawer)
    expect(drawer.props('placement')).toBe('bottom')
    expect(drawer.props('height')).toBe(420)
    expect(drawer.props('closable')).toBe(false)
    expect(drawer.props('maskClosable')).toBe(false)
    expect(drawer.props('keyboard')).toBe(false)
    expect(document.querySelector('[role="dialog"][aria-label="Install"] .ant-drawer-footer')?.textContent).toBe('Install package')
    expect(wrapper.findComponent(Modal).exists()).toBe(false)
  }
  finally {
    wrapper.unmount()
    mock.mockRestore()
  }
})
