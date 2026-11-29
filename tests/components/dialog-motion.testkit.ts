import type { VueWrapper } from '@vue/test-utils'
import { flushPromises } from '@vue/test-utils'
import { Drawer, Modal } from 'ant-design-vue'
import { expect } from 'vitest'
import AppDialog from '@/components/AppDialog.vue'

/** Vue Test Utils stubs the CSS transition. Deliver the native completion callback explicitly. */
export async function finishDialogExit(owner: Pick<VueWrapper, 'findAllComponents'>, title?: string): Promise<void> {
  const dialog = owner.findAllComponents(AppDialog).find(item => title === undefined || item.props('title') === title)!
  expect(dialog.props('open')).toBe(false)
  const drawer = dialog.findComponent(Drawer)
  if (drawer.exists())
    drawer.vm.$emit('afterOpenChange', false)
  else
    dialog.getComponent(Modal).props('afterClose')?.()
  await flushPromises()
}
