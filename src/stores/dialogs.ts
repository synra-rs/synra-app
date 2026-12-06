import type { Ref } from 'vue'
import { defineStore } from 'pinia'
import { computed, onScopeDispose, reactive, watch } from 'vue'

export interface DialogLayer {
  id?: symbol
  parent?: symbol | undefined
}

interface DialogRequest {
  priority: number
  dismiss?: () => void
  parent?: symbol
}

const useDialogsStore = defineStore('dialogs', () => {
  const requests = reactive(new Map<symbol, DialogRequest>())
  const activeRequest = computed(() => [...requests].sort((a, b) => b[1].priority - a[1].priority)[0])
  const active = computed(() => activeRequest.value?.[0])
  const visible = computed(() => {
    const layers = new Set<symbol>()
    let id = active.value
    while (id && requests.has(id) && !layers.has(id)) {
      layers.add(id)
      id = requests.get(id)?.parent
    }
    return layers
  })

  function dismissActive(): boolean {
    const request = activeRequest.value?.[1]
    if (!request)
      return false
    request.dismiss?.()
    return true
  }

  return {
    requests,
    active,
    visible,
    dismissActive
  }
})

/** Keep the active dialog and its explicitly linked parent layers visible. */
export function useDialogVisibility(requested: Ref<boolean>, priority = 0, dismiss?: () => void, { id = Symbol('dialog'), parent }: DialogLayer = {}) {
  const dialogs = useDialogsStore()
  watch(requested, (open) => {
    if (!open) {
      dialogs.requests.delete(id)
      return
    }
    const request: DialogRequest = { priority }
    if (dismiss)
      request.dismiss = dismiss
    if (parent)
      request.parent = parent
    dialogs.requests.set(id, request)
  }, { immediate: true, flush: 'sync' })
  onScopeDispose(() => dialogs.requests.delete(id))
  return computed(() => requested.value && dialogs.visible.has(id))
}

/** Handle the mobile back action at the highest visible dialog before leaving the page or app. */
export function dismissActiveDialog(): boolean {
  return useDialogsStore().dismissActive()
}

/** Includes the active request during its exit transition. */
export function useHasOpenDialog() {
  const dialogs = useDialogsStore()
  return computed(() => dialogs.active !== undefined)
}
