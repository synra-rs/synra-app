import type { Ref } from 'vue'
import type { DialogLayer } from '../stores/dialogs'
import { computed, ref, watch } from 'vue'
import { useDialogVisibility } from '../stores/dialogs'

interface DialogOptions {
  requested?: Ref<boolean>
  canClose?: () => boolean
  layer?: DialogLayer
}

export function useAnimatedDialog(priority: number, onClose: () => void, options: DialogOptions = {}) {
  const requested = options.requested ?? ref(true)
  const closing = ref(false)
  const presented = useDialogVisibility(requested, priority, close, options.layer)
  const visible = computed(() => presented.value && !closing.value)
  let complete: (() => void) | undefined

  watch(requested, (open) => {
    if (!open) {
      closing.value = false
      complete = undefined
    }
  }, { flush: 'sync' })

  function close(): void {
    if (options.canClose?.() !== false)
      leave(onClose)
  }

  function leave(after: () => void): void {
    if (closing.value)
      return
    if (!presented.value) {
      after()
      return
    }
    // Keep the request at its current priority until the dialog finishes its exit.
    complete = after
    closing.value = true
  }

  function finishClose(): void {
    const after = complete
    complete = undefined
    after?.()
  }

  return { visible, close, leave, finishClose }
}
