// @vitest-environment jsdom
import { flushPromises, mount } from '@vue/test-utils'
import { Drawer } from 'ant-design-vue'
import { beforeEach, expect, it } from 'vitest'
import AppDialog from '@/components/AppDialog.vue'
import { installBrowserApis } from '@/testing/browser'

beforeEach(() => {
  installBrowserApis()
  const matchMedia = window.matchMedia
  window.matchMedia = query => ({
    ...matchMedia(query),
    matches: query.includes('pointer: coarse')
  })
})

async function openSheet() {
  const wrapper = mount(AppDialog, {
    attachTo: document.body,
    props: { open: true, title: 'Task details' },
    slots: { default: '<p>Trace ID</p>' }
  })
  await flushPromises()
  const panel = document.querySelector<HTMLElement>('.ant-drawer-content-wrapper')!
  const handle = panel.querySelector<HTMLElement>('.app-bottom-sheet-handle')!
  Object.defineProperty(panel, 'offsetHeight', { value: 320 })
  let captured: number | undefined
  handle.setPointerCapture = (id) => {
    captured = id
  }
  handle.hasPointerCapture = id => captured === id
  handle.releasePointerCapture = () => {
    captured = undefined
  }
  return { wrapper, panel, handle }
}

function pointer(target: HTMLElement, type: string, y: number, time: number, x = 0): void {
  const event = new MouseEvent(type, {
    bubbles: true,
    cancelable: true,
    clientX: x,
    clientY: y
  })
  Object.defineProperties(event, {
    pointerId: { value: 1 },
    isPrimary: { value: true },
    timeStamp: { value: time }
  })
  target.dispatchEvent(event)
}

it('follows the pointer and dismisses a deliberate pull on release after a pause', async () => {
  const { wrapper, panel, handle } = await openSheet()
  try {
    pointer(handle, 'pointerdown', 0, 0)
    pointer(handle, 'pointermove', 102, 250)
    await flushPromises()
    expect(panel.style.getPropertyValue('--app-sheet-offset')).toBe('102px')
    expect(wrapper.emitted('cancel')).toBeUndefined()

    // The consumer can change open during the same update as the dismissal event.
    pointer(handle, 'pointerup', 102, 700)
    await wrapper.setProps({ open: false })
    expect(wrapper.emitted('cancel')).toHaveLength(1)
    expect(panel.style.getPropertyValue('--app-sheet-offset')).toBe('102px')
    wrapper.getComponent(Drawer).vm.$emit('afterOpenChange', false)
    await flushPromises()
    expect(panel.style.getPropertyValue('--app-sheet-offset')).toBe('0px')
    expect(wrapper.emitted('closed')).toHaveLength(1)
  }
  finally {
    wrapper.unmount()
  }
})

it('dismisses a short downward flick with sufficient release velocity', async () => {
  const { wrapper, panel, handle } = await openSheet()
  try {
    pointer(handle, 'pointerdown', 0, 0)
    pointer(handle, 'pointermove', 34, 36)
    pointer(handle, 'pointerup', 38, 48)
    await flushPromises()
    expect(wrapper.emitted('cancel')).toHaveLength(1)
    expect(panel.style.getPropertyValue('--app-sheet-offset')).toBe('0px')
  }
  finally {
    wrapper.unmount()
  }
})

it.each([
  { gesture: 'short pull with a pause', middle: 45, end: 45 },
  { gesture: 'pull reversed towards the top', middle: 102, end: 20 },
  {
    gesture: 'pointer cancellation',
    middle: 102,
    end: 102,
    release: 'pointercancel'
  },
  {
    gesture: 'lost pointer capture',
    middle: 102,
    end: 102,
    release: 'lostpointercapture'
  },
  {
    gesture: 'horizontal swipe',
    middle: 60,
    end: 120,
    x: 160
  }
])('returns to rest after $gesture', async ({ middle, end, release = 'pointerup', x }) => {
  const { wrapper, panel, handle } = await openSheet()
  try {
    pointer(handle, 'pointerdown', 0, 0)
    pointer(handle, 'pointermove', middle, 200, x)
    pointer(handle, 'pointermove', end, 400, x)
    pointer(handle, release, end, 600, x)
    await flushPromises()
    expect(panel.style.getPropertyValue('--app-sheet-offset')).toBe('0px')
    expect(wrapper.emitted('cancel')).toBeUndefined()
  }
  finally {
    wrapper.unmount()
  }
})

it('starts gestures only on the handle and withdraws it while dismissal is blocked', async () => {
  const { wrapper, panel, handle } = await openSheet()
  try {
    const body = panel.querySelector<HTMLElement>('.ant-drawer-body')!
    pointer(body, 'pointerdown', 0, 0)
    pointer(body, 'pointermove', 102, 100)
    pointer(body, 'pointerup', 102, 200)
    expect(wrapper.emitted('cancel')).toBeUndefined()

    pointer(handle, 'pointerdown', 0, 300)
    pointer(handle, 'pointermove', 102, 500)
    await wrapper.setProps({ closable: false, keyboard: false, maskClosable: false })
    expect(panel.querySelector('.app-bottom-sheet-handle')).toBeNull()
    expect(handle.hasPointerCapture(1)).toBe(false)
    expect(panel.style.getPropertyValue('--app-sheet-offset')).toBe('0px')
    expect(wrapper.emitted('cancel')).toBeUndefined()
  }
  finally {
    wrapper.unmount()
  }
})
