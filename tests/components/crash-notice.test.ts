// @vitest-environment jsdom
/**
 * The startup crash notice, mounted.
 *
 * What is asserted is the three actions 18 §7.3 names and the filter that makes the notice about the last run rather than
 * about every crash ever recorded. The window's five minutes is the same one `StartupVerdict` uses; if the two ever
 * disagreed, the banner would claim a crash that safe mode ignored, or stay silent about the one that caused it.
 */

import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { dismissActiveDialog } from '@/stores/dialogs'
import { installBrowserApis } from '@/testing/browser'
import { finishDialogExit } from './dialog-motion.testkit'

const mocks = vi.hoisted(() => ({
  call: vi.fn()
}))

vi.mock('@/app/kernel', () => ({
  kernel: { call: mocks.call }
}))

const CrashNotice = (await import('@/components/CrashNotice.vue')).default
const { messages } = await import('@/messages')

const RECENT = {
  atMs: Date.now(),
  version: '0.1.0',
  location: 'src/plugin.rs:42',
  message: 'the plugin panicked'
}

const OLD = {
  atMs: Date.now() - 6 * 60 * 1000,
  version: '0.1.0',
  location: 'src/elsewhere.rs:1',
  message: 'a crash from last week'
}

function report(value: unknown): { ok: true, value: unknown } {
  return { ok: true, value }
}

beforeEach(() => {
  installBrowserApis()
  setActivePinia(createPinia())
  mocks.call.mockReset()
})

describe('the crash notice', () => {
  it('shows a recent report and keeps the old ones out of the prompt', async () => {
    mocks.call.mockResolvedValueOnce(report([RECENT, OLD]))

    const wrapper = mount(CrashNotice)
    await flushPromises()

    expect(wrapper.text()).toContain(messages.crash.title)
    expect(wrapper.text()).toContain(messages.crash.detail(1))
    expect(wrapper.text()).not.toContain(OLD.message)
    wrapper.unmount()
  })

  it('keeps a report whose clock is ahead of ours rather than hiding it', async () => {
    // ★ The cut is `atMs >= now - window`, with no upper bound. A report stamped in the future means the clock moved
    //   backwards between the write and this read — the kernel makes the same choice in `CrashReport::is_recent`. An
    //   upper bound would hide exactly the crash someone is looking for. The list above tests the old side only.
    mocks.call.mockResolvedValueOnce(report([
      { ...RECENT, atMs: Date.now() + 60 * 60 * 1000 }
    ]))

    const wrapper = mount(CrashNotice)
    await flushPromises()

    expect(wrapper.text()).toContain(messages.crash.title)
    expect(wrapper.text()).toContain(messages.crash.detail(1))
    wrapper.unmount()
  })

  it('stays silent when every report is older than the prompt window', async () => {
    mocks.call.mockResolvedValueOnce(report([OLD]))

    const wrapper = mount(CrashNotice)
    await flushPromises()

    expect(wrapper.text()).not.toContain(messages.crash.title)
    wrapper.unmount()
  })

  it('shows the details on request and deletes the reports on ignore', async () => {
    mocks.call.mockResolvedValueOnce(report([RECENT])).mockResolvedValueOnce(report(null))

    const wrapper = mount(CrashNotice)
    await flushPromises()

    const show = wrapper.findAll('button').find(button => button.text() === messages.crash.showDetails)
    expect(show, 'the details button is missing').toBeDefined()
    await show?.trigger('click')
    await flushPromises()
    expect(wrapper.text()).not.toContain(RECENT.message)
    const drawer = document.querySelector('.ant-drawer-open')
    expect(drawer?.textContent).toContain(RECENT.message)
    expect(drawer?.textContent).toContain(RECENT.location)
    expect(dismissActiveDialog()).toBe(true)
    await flushPromises()
    await finishDialogExit(wrapper)

    const ignore = wrapper.findAll('button').find(button => button.text() === messages.crash.ignore)
    expect(ignore, 'the ignore button is missing').toBeDefined()
    await ignore?.trigger('click')
    await flushPromises()

    expect(mocks.call).toHaveBeenCalledWith('diag_crash_dismiss')
    expect(wrapper.text()).not.toContain(messages.crash.title)
    wrapper.unmount()
  })

  it('writes a bundle and names its path rather than only saying it worked', async () => {
    mocks.call
      .mockResolvedValueOnce(report([RECENT]))
      .mockResolvedValueOnce(report({ path: 'C:/data/synra-diagnostics.json', included: [], excluded: [] }))

    const wrapper = mount(CrashNotice)
    await flushPromises()

    const exportButton = wrapper.findAll('button').find(button => button.text() === messages.crash.exportBundle)
    expect(exportButton, 'the export button is missing').toBeDefined()
    await exportButton?.trigger('click')
    await flushPromises()

    expect(mocks.call).toHaveBeenCalledWith('diag_export', {
      options: { includeAudit: false, includeDebugLogs: false }
    })
    expect(wrapper.text()).toContain('C:/data/synra-diagnostics.json')
    wrapper.unmount()
  })

  it('says what the bundle holds and what it left out', async () => {
    // ★ `diag_export` answers `included`/`excluded`, and this banner used to ignore both — a bundle written without the
    // audit log looked like a complete one. The path alone does not tell the person receiving it what is missing.
    mocks.call
      .mockResolvedValueOnce(report([RECENT]))
      .mockResolvedValueOnce(report({
        path: 'C:/data/synra-diagnostics.json',
        included: ['system', 'logs'],
        excluded: ['audit']
      }))

    const wrapper = mount(CrashNotice)
    await flushPromises()

    await wrapper.findAll('button').find(button => button.text() === messages.crash.exportBundle)?.trigger('click')
    await flushPromises()

    expect(wrapper.text()).toContain(messages.crash.bundleIncluded('system; logs'))
    expect(wrapper.text()).toContain(messages.crash.bundleExcluded('audit'))
    wrapper.unmount()
  })

  it('does not claim anything was left out when nothing was', async () => {
    // The other direction: an empty `excluded` must not draw a "Left out:" line with nothing after it.
    mocks.call
      .mockResolvedValueOnce(report([RECENT]))
      .mockResolvedValueOnce(report({
        path: 'C:/data/synra-diagnostics.json',
        included: ['system'],
        excluded: []
      }))

    const wrapper = mount(CrashNotice)
    await flushPromises()

    await wrapper.findAll('button').find(button => button.text() === messages.crash.exportBundle)?.trigger('click')
    await flushPromises()

    expect(wrapper.text()).toContain(messages.crash.bundleIncluded('system'))
    expect(wrapper.text()).not.toContain(messages.crash.bundleExcluded(''))
    wrapper.unmount()
  })
})
