// @vitest-environment jsdom
import { flushPromises } from '@vue/test-utils'
import { expect, it, vi } from 'vitest'
import { field, messages, mountPalette, open, options, type, usePluginsStore } from './search-palette.testkit'

it.each([true, false])('clears the query without dismissing search when narrow=%s', async (narrow) => {
  const matchMedia = window.matchMedia
  const mock = vi.spyOn(window, 'matchMedia').mockImplementation(query => ({
    ...matchMedia(query),
    matches: narrow && query.includes('pointer: coarse')
  }))
  try {
    usePluginsStore().applySnapshot([])
    const { wrapper } = mountPalette()
    const clear = () => document.querySelector<HTMLButtonElement>(`button[aria-label="${messages.search.clear}"]`)
    await open(wrapper)
    expect(clear()).toBeNull()
    const resultPane = document.querySelector('.search-palette-results')!
    const initialResults = options().map(item => item.textContent)
    await type('a query that matches nothing')
    expect(options()).toHaveLength(0)
    expect(resultPane.querySelector('[role="status"]')?.textContent).toContain(messages.search.empty)
    clear()!.focus()
    clear()!.click()
    await flushPromises()
    expect(field().value).toBe('')
    expect(document.activeElement).toBe(field())
    expect(options().map(item => item.textContent)).toEqual(initialResults)
    expect(resultPane.querySelector('[role="status"]')).toBeNull()
    expect(clear()).toBeNull()
  }
  finally {
    mock.mockRestore()
  }
})
