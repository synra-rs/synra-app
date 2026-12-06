// @vitest-environment jsdom
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { beforeEach, expect, it, vi } from 'vitest'
import AppDialog from '@/components/AppDialog.vue'
import DetailsButton from '@/components/DetailsButton.vue'
import { installBrowserApis } from '@/testing/browser'
import { finishDialogExit } from './dialog-motion.testkit'

beforeEach(installBrowserApis)

it('opens a named desktop modal and handles the platform cancel event', async () => {
  const wrapper = mount(AppDialog, {
    props: { open: true, title: 'Install', width: 580 }
  })
  try {
    await flushPromises()
    const modal = document.querySelector<HTMLDialogElement>('dialog[open]')!
    expect(modal.classList.contains('app-dialog--modal')).toBe(true)
    expect(modal.getAttribute('aria-label')).toBe('Install')
    expect(modal.style.getPropertyValue('--app-dialog-width')).toBe('580px')
    expect(modal.querySelector('.app-dialog__close')).not.toBeNull()
    modal.dispatchEvent(new Event('cancel', { cancelable: true }))
    expect(wrapper.emitted('cancel')).toHaveLength(1)
  }
  finally {
    wrapper.unmount()
  }
})

it('dismisses from the inspector backdrop and returns focus to its trigger', async () => {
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
    const trigger = wrapper.get<HTMLButtonElement>('button[aria-haspopup="dialog"]')
    trigger.element.focus()
    await trigger.trigger('click')
    await flushPromises()
    const modal = document.querySelector<HTMLDialogElement>('dialog.app-dialog--right[open]')!
    expect(modal.textContent).toContain('Trace ID')
    expect(modal.querySelector('.app-dialog__close')).not.toBeNull()
    modal.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true }))
    modal.click()
    await finishDialogExit(wrapper, 'Task details')
    expect(document.activeElement).toBe(trigger.element)
    await trigger.trigger('click')
    expect(document.querySelector('dialog.app-dialog--right[open]')).not.toBeNull()
  }
  finally {
    wrapper.unmount()
  }
})

it('returns focus to the open drawer when the overlaid dialog has no focused opener', async () => {
  const drawer = mount(AppDialog, {
    props: { open: true, drawer: true, title: 'Plugin details' },
    attachTo: document.body
  })
  const sync = mount(AppDialog, {
    props: { open: false, overDrawer: true, title: 'Sync plugin' },
    attachTo: document.body
  })
  try {
    await flushPromises()
    const heading = document.querySelector<HTMLElement>('dialog[open] .app-dialog__title')!
    heading.blur()
    expect(document.activeElement).toBe(document.body)
    await sync.setProps({ open: true })
    await flushPromises()
    await sync.setProps({ open: false })
    await finishDialogExit(sync, 'Sync plugin')
    expect(document.activeElement).toBe(heading)
  }
  finally {
    sync.unmount()
    drawer.unmount()
  }
})

it('uses a named mobile sheet and prevents dismissal while the operation is busy', async () => {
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
    const modal = document.querySelector<HTMLDialogElement>('dialog.app-dialog--bottom[open]')!
    expect(modal.style.getPropertyValue('--app-dialog-height')).toBe('420px')
    expect(modal.querySelector('.app-dialog__close')).toBeNull()
    expect(modal.querySelector('.app-dialog__footer')?.textContent).toBe('Install package')
    modal.dispatchEvent(new Event('cancel', { cancelable: true }))
    modal.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true }))
    modal.click()
    expect(wrapper.emitted('cancel')).toBeUndefined()
  }
  finally {
    wrapper.unmount()
    mock.mockRestore()
  }
})
