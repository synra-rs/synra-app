import type { VueWrapper } from '@vue/test-utils'
import { flushPromises } from '@vue/test-utils'
import { expect } from 'vitest'

/** The test DOM has no animations, so dialog completion follows the next Vue update. */
export async function finishDialogExit(_owner: Pick<VueWrapper, 'findAllComponents'>, title?: string): Promise<void> {
  await flushPromises()
  if (title) {
    const dialogs = Array.from(document.querySelectorAll('dialog[open]'))
    expect(dialogs.some(dialog => dialog.getAttribute('aria-label') === title)).toBe(false)
  }
}
