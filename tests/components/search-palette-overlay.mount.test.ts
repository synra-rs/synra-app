// @vitest-environment jsdom
import { flushPromises } from '@vue/test-utils'
import { Modal } from 'ant-design-vue'
import { expect, it } from 'vitest'
import { effectScope, ref } from 'vue'
import { dismissActiveDialog, useDialogVisibility } from '@/stores/dialogs'
import { finishDialogExit } from './dialog-motion.testkit'
import { mountPalette, open } from './search-palette.testkit'

it('blocks the search shortcut and trigger while a custom overlay is registered', async () => {
  const { wrapper } = mountPalette()
  const scope = effectScope()
  try {
    scope.run(() => useDialogVisibility(ref(true), 110))
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: '/', bubbles: true }))
    await open(wrapper)
    expect(document.querySelector('input[role="combobox"]')).toBeNull()
  }
  finally {
    scope.stop()
  }
})

it('keeps the underlying dialog suspended until search finishes closing', async () => {
  const { wrapper } = mountPalette()
  await open(wrapper)
  const scope = effectScope()
  try {
    const behind = scope.run(() => useDialogVisibility(ref(true), 20))!
    expect(dismissActiveDialog()).toBe(true)
    await flushPromises()
    expect(wrapper.getComponent(Modal).props('open')).toBe(false)
    expect(behind.value).toBe(false)
    await finishDialogExit(wrapper)
    expect(behind.value).toBe(true)
  }
  finally {
    scope.stop()
  }
})
