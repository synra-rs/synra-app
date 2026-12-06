interface LegacyDialogLayer {
  node: HTMLDialogElement
  focus: () => void
  isInteractive: () => boolean
  setDepth: (depth: number) => void
}

const layers: LegacyDialogLayer[] = []
let restoreHost: (() => void) | undefined

function topLayer(): LegacyDialogLayer | undefined {
  return layers[layers.length - 1]
}

function blockHost(): () => void {
  const app = document.getElementById('app')
  if (!app)
    return () => {}

  const wasInert = app.inert
  const previous = app.getAttribute('aria-hidden')
  app.inert = true
  app.setAttribute('aria-hidden', 'true')
  return () => {
    app.inert = wasInert
    if (previous === null)
      app.removeAttribute('aria-hidden')
    else
      app.setAttribute('aria-hidden', previous)
  }
}

function setCovered(layer: LegacyDialogLayer, covered: boolean): void {
  layer.node.inert = covered
  if (covered)
    layer.node.setAttribute('aria-hidden', 'true')
  else
    layer.node.removeAttribute('aria-hidden')
}

function containFocus(event: FocusEvent): void {
  const layer = topLayer()
  const target = event.target
  if (!layer || !(target instanceof HTMLElement) || layer.node.contains(target))
    return
  if (layer.isInteractive())
    layer.focus()
  else
    target.blur()
}

/** Provide the older webview with the ordering and input isolation of a modal top layer. */
export function createLegacyDialogLayer(layer: LegacyDialogLayer) {
  function remove(): void {
    const index = layers.indexOf(layer)
    if (index !== -1)
      layers.splice(index, 1)
  }

  function isTop(): boolean {
    return topLayer() === layer
  }

  function present(): void {
    const wasEmpty = layers.length === 0
    remove()
    layers.push(layer)
    setCovered(layer, false)
    // Move focus before hiding its former ancestor from assistive technology.
    layer.focus()
    layers.forEach((item, depth) => {
      item.setDepth(depth)
      if (item !== layer)
        setCovered(item, true)
    })
    if (wasEmpty) {
      restoreHost = blockHost()
      document.addEventListener('focusin', containFocus)
    }
  }

  function release(previous?: HTMLElement): void {
    const restoreFocus = isTop()
    remove()
    setCovered(layer, false)
    if (!restoreFocus)
      return

    const next = topLayer()
    if (next) {
      setCovered(next, false)
    }
    else {
      document.removeEventListener('focusin', containFocus)
      restoreHost?.()
      restoreHost = undefined
    }
    if (previous?.isConnected && (!next || next.node.contains(previous)))
      previous.focus({ preventScroll: true })
    if (next?.isInteractive() && !next.node.contains(document.activeElement))
      next.focus()
  }

  return { present, release, isTop }
}
