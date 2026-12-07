// @vitest-environment jsdom
import { mount } from '@vue/test-utils'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { defineComponent, h, nextTick } from 'vue'
import { useKeyboardOcclusion } from '@/app/use-keyboard-occlusion'
import { installBrowserApis } from '@/testing/browser'

beforeEach(() => {
  installBrowserApis()
  vi.stubGlobal('innerWidth', 390)
  vi.stubGlobal('innerHeight', 844)
})

afterEach(() => vi.unstubAllGlobals())

function mountEditor(isMobileHost: boolean) {
  return mount(defineComponent({
    setup() {
      const occluded = useKeyboardOcclusion(() => isMobileHost)
      return () => h('main', {
        'data-occluded': String(occluded.value)
      }, [
        h('input')
      ])
    }
  }), { attachTo: document.body })
}

it('restores the tab bar when a resized native window expands while the input remains focused', async () => {
  const wrapper = mountEditor(true)
  try {
    const input = wrapper.get('input').element
    input.focus()
    expect(wrapper.attributes('data-occluded')).toBe('false')
    vi.stubGlobal('innerHeight', 540)
    window.dispatchEvent(new Event('resize'))
    await nextTick()
    expect(wrapper.attributes('data-occluded')).toBe('true')

    vi.stubGlobal('innerHeight', 844)
    window.dispatchEvent(new Event('resize'))
    await nextTick()
    expect(wrapper.attributes('data-occluded')).toBe('false')
    expect(document.activeElement).toBe(input)
  }
  finally { wrapper.unmount() }
})

it('reacts to a shrinking visual viewport only during mobile text editing', async () => {
  const viewport = Object.assign(new EventTarget(), { height: 844, scale: 1 })
  vi.stubGlobal('visualViewport', viewport)
  const wrapper = mountEditor(true)
  try {
    viewport.height = 520
    viewport.dispatchEvent(new Event('resize'))
    await nextTick()
    expect(wrapper.attributes('data-occluded')).toBe('false')
    wrapper.get('input').element.focus()
    await nextTick()
    expect(wrapper.attributes('data-occluded')).toBe('true')

    viewport.height = 844
    viewport.dispatchEvent(new Event('resize'))
    await nextTick()
    expect(wrapper.attributes('data-occluded')).toBe('false')
  }
  finally { wrapper.unmount() }
})
