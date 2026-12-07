import { onMounted, onUnmounted, ref } from 'vue'

const INPUT_TYPES = new Set([
  'text',
  'search',
  'url',
  'tel',
  'email',
  'password',
  'number'
])
// Bring the tab bar out of the editing space only for keyboard-sized changes.
const MIN_KEYBOARD_HEIGHT = 96

function isEditingText(element: Element | null): boolean {
  if (element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement) {
    return !element.disabled && !element.readOnly && element.inputMode !== 'none'
      && (element instanceof HTMLTextAreaElement || INPUT_TYPES.has(element.type))
  }
  return element instanceof HTMLElement && element.isContentEditable === true
}

export function useKeyboardOcclusion(isMobileHost: () => boolean) {
  const occluded = ref(false)
  let detach: (() => void) | undefined

  onMounted(() => {
    const viewport = window.visualViewport
    const touch = window.matchMedia?.('(any-pointer: coarse)')
    let width = window.innerWidth
    let fullHeight = window.innerHeight
    let blurFrame = 0

    function refresh(): void {
      const editing = isEditingText(document.activeElement)
      const { innerWidth, innerHeight } = window
      if (innerWidth !== width || !editing) {
        width = innerWidth
        fullHeight = innerHeight
      }
      else {
        fullHeight = Math.max(fullHeight, innerHeight)
      }

      const visualLoss = viewport?.scale === 1
        ? innerHeight - viewport.height
        : 0
      const heightLost = Math.max(fullHeight - innerHeight, visualLoss)
      occluded.value = (isMobileHost() || touch?.matches === true) && editing && heightLost >= MIN_KEYBOARD_HEIGHT
    }

    function refreshAfterBlur(): void {
      window.cancelAnimationFrame(blurFrame)
      blurFrame = window.requestAnimationFrame(refresh)
    }

    window.addEventListener('resize', refresh)
    viewport?.addEventListener('resize', refresh)
    document.addEventListener('focusin', refresh)
    document.addEventListener('focusout', refreshAfterBlur)
    touch?.addEventListener?.('change', refresh)
    refresh()

    detach = () => {
      window.cancelAnimationFrame(blurFrame)
      window.removeEventListener('resize', refresh)
      viewport?.removeEventListener('resize', refresh)
      document.removeEventListener('focusin', refresh)
      document.removeEventListener('focusout', refreshAfterBlur)
      touch?.removeEventListener?.('change', refresh)
    }
  })

  onUnmounted(() => detach?.())
  return occluded
}
