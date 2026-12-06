/** Browser features used by mounted app components. */
export function installBrowserApis(): void {
  window.matchMedia = (media: string) => ({
    matches: false,
    media,
    onchange: null,
    addListener() {},
    removeListener() {},
    addEventListener() {},
    removeEventListener() {},
    dispatchEvent: () => false
  }) as MediaQueryList
  installDialogApis()
  const observer = class {
    observe() {}
    unobserve() {}
    disconnect() {}
    takeRecords() { return [] }
  }
  globalThis.ResizeObserver = observer as unknown as typeof ResizeObserver
  globalThis.IntersectionObserver = observer as unknown as typeof IntersectionObserver
}

/** Supply native dialog behavior that jsdom does not implement. */
export function installDialogApis(): void {
  const dialog = HTMLDialogElement.prototype
  dialog.showModal ??= function () {
    this.open = true
    this.querySelector<HTMLElement>('input, button, [tabindex]')?.focus()
  }
  dialog.close ??= function () {
    this.open = false
    if (document.activeElement instanceof HTMLElement && this.contains(document.activeElement))
      document.activeElement.blur()
  }
}
