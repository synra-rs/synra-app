let openCount = 0
let restore: (() => void) | undefined

/** Older webviews have no modal top layer. Hide the host until its last fallback dialog closes. */
export function hideMainFromAssistiveTechnology(): () => void {
  const app = document.getElementById('app')
  if (app && openCount === 0) {
    const previous = app.getAttribute('aria-hidden')
    app.setAttribute('aria-hidden', 'true')
    restore = () => {
      if (previous == null)
        app.removeAttribute('aria-hidden')
      else
        app.setAttribute('aria-hidden', previous)
    }
  }
  openCount += 1
  return () => {
    openCount -= 1
    if (openCount === 0) {
      restore?.()
      restore = undefined
    }
  }
}
