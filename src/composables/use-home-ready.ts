import type { Ref } from 'vue'
import { watch } from 'vue'
import { hasTauriInternals } from '../ipc/tauri'

let reported = false

/** Report the first frame after the initial activity reads settle and Vue patches the page. */
export function observeHomeReady(loaded: Ref<boolean>) {
  if (reported || !hasTauriInternals())
    return

  watch(loaded, (ready, _, cleanup) => {
    if (!ready || reported)
      return
    const frame = requestAnimationFrame(() => {
      reported = true
      void import('@tauri-apps/api/event')
        .then(({ emitTo }) => emitTo({ kind: 'App' }, 'synra-home-ready'))
        .catch(() => { /* Diagnostics must never block startup. */ })
    })
    cleanup(() => cancelAnimationFrame(frame))
  }, { flush: 'post' })
}
