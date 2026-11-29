import { nextTick, ref } from 'vue'

interface DragSample {
  y: number
  time: number
}

interface SheetDrag {
  id: number
  handle: HTMLElement
  startX: number
  startY: number
  height: number
  samples: DragSample[]
}

const DRAG_SLOP = 8
const VELOCITY_WINDOW = 100
const FLICK_DISTANCE = 32
const FLICK_SPEED = 0.5

export function useBottomSheetDrag(panelSelector: string, enabled: () => boolean, dismiss: () => void) {
  const dragging = ref(false)
  const offset = ref(0)
  let gesture: SheetDrag | undefined

  function startDrag(event: PointerEvent): void {
    if (!enabled() || gesture || !event.isPrimary || event.button !== 0 || !(event.currentTarget instanceof HTMLElement))
      return
    const handle = event.currentTarget
    const panel = handle.closest<HTMLElement>(panelSelector)
    if (!panel?.offsetHeight)
      return

    gesture = {
      id: event.pointerId,
      handle,
      startX: event.clientX,
      startY: event.clientY,
      height: panel.offsetHeight,
      samples: [
        { y: event.clientY, time: event.timeStamp }
      ]
    }
    handle.setPointerCapture(event.pointerId)
    event.preventDefault()
  }

  function moveDrag(event: PointerEvent): void {
    const drag = gesture
    if (!drag || drag.id !== event.pointerId)
      return

    const distance = event.clientY - drag.startY
    if (!dragging.value) {
      const horizontal = Math.abs(event.clientX - drag.startX)
      if (Math.max(horizontal, Math.abs(distance)) < DRAG_SLOP)
        return
      if (horizontal >= Math.abs(distance)) {
        stopTracking()
        return
      }
      dragging.value = true
    }

    offset.value = Math.min(drag.height, Math.max(0, distance))
    const from = event.timeStamp - VELOCITY_WINDOW
    while (drag.samples[0] && drag.samples[0].time < from)
      drag.samples.shift()
    drag.samples.push({ y: event.clientY, time: event.timeStamp })
  }

  function finishDrag(event: PointerEvent): void {
    const drag = gesture
    if (!drag || drag.id !== event.pointerId)
      return

    moveDrag(event)
    const first = drag.samples[0]
    const speed = first
      ? (event.clientY - first.y) / Math.max(1, event.timeStamp - first.time)
      : 0
    const threshold = Math.min(120, Math.max(64, drag.height * 0.25))
    const shouldDismiss = enabled() && dragging.value && (
      offset.value >= threshold || (offset.value >= FLICK_DISTANCE && speed >= FLICK_SPEED)
    )
    if (!shouldDismiss) {
      resetDrag()
      return
    }

    stopTracking()
    dismiss()
    // Keep the release offset during the exit. If the consumer keeps it open, let it spring back.
    void nextTick(() => {
      if (enabled())
        resetDrag()
    })
  }

  function stopTracking(): void {
    const drag = gesture
    gesture = undefined
    dragging.value = false
    if (drag?.handle.hasPointerCapture(drag.id))
      drag.handle.releasePointerCapture(drag.id)
  }

  function resetDrag(): void {
    stopTracking()
    offset.value = 0
  }

  function cancelDrag(event: PointerEvent): void {
    if (gesture?.id === event.pointerId)
      resetDrag()
  }

  return {
    dragging,
    offset,
    startDrag,
    moveDrag,
    finishDrag,
    cancelDrag,
    stopTracking,
    resetDrag
  }
}
