import { nextTick } from 'vue'

export function useDialogMotion(scrim: () => HTMLElement | undefined) {
  let sequence = 0

  function canAnimate(dialog: HTMLDialogElement): boolean {
    return typeof dialog.getAnimations === 'function'
      && !window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches
  }

  function enter(dialog: HTMLDialogElement): void {
    const request = ++sequence
    void nextTick(() => {
      if (request !== sequence)
        return

      const backdrop = scrim()
      if (canAnimate(dialog)) {
        // Commit the transparent state before changing either layer.
        void getComputedStyle(dialog).opacity
        const backdropStyle = backdrop
          ? getComputedStyle(backdrop)
          : getComputedStyle(dialog, '::backdrop')
        void backdropStyle.opacity
      }
      backdrop?.setAttribute('data-presented', '')
      dialog.setAttribute('data-presented', '')
    })
  }

  function leave(dialog: HTMLDialogElement, onFinish: () => void): void {
    const request = ++sequence
    scrim()?.removeAttribute('data-presented')
    dialog.removeAttribute('data-presented')
    const animations = canAnimate(dialog)
      ? dialog.getAnimations()
      : []
    if (!animations.length) {
      onFinish()
      return
    }

    void Promise.allSettled(animations.map(animation => animation.finished)).then(() => {
      if (request === sequence)
        onFinish()
    })
  }

  function cancel(): void {
    sequence += 1
  }

  return { enter, leave, cancel }
}
