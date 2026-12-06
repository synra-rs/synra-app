// @vitest-environment jsdom
import { flushPromises } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import { answer, closeDiagnostic, diagnosticDrawer, ErrorNotice, IDENTITY, messages, mocks, mountPage, NO_METRICS, openCategory, openDiagnostic } from './settings.testkit'

describe('settings diagnostics', () => {
  it('draws the metrics the recorder holds, keyed the way the kernel names them', async () => {
    answer({
      config_get: { values: {}, overridden: [] },
      identity_get: IDENTITY,
      diag_metrics: {
        values: [
          {
            key: {
              name: 'host_calls_total',
              labels: [
                ['plugin', '@acme/hello']
              ]
            },
            value: { kind: 'counter', value: 7 }
          },
          {
            key: { name: 'host_call_ms', labels: [] },
            value: {
              kind: 'histogram',
              value: {
                bounds: [1, 10],
                buckets: [2, 3, 1],
                count: 6,
                sum: 30
              }
            }
          }
        ],
        overflowedTotal: 0,
        maxSeriesPerMetric: 1000
      }
    })
    const wrapper = await mountPage()
    await flushPromises()
    await openDiagnostic(wrapper, messages.settings.metrics.title)
    await flushPromises()
    expect(diagnosticDrawer().text()).toContain('host_calls_total{plugin=@acme/hello}')
    expect(diagnosticDrawer().text()).toContain('7')
    expect(diagnosticDrawer().text()).toContain(messages.settings.metrics.histogram(6, '5.00'))
    wrapper.unmount()
  })
  it('polls metrics only while the performance section is visible', async () => {
    answer({
      config_get: { values: {}, overridden: [] },
      identity_get: IDENTITY
    })
    vi.useFakeTimers()
    const wrapper = await mountPage()
    try {
      await flushPromises()
      expect(mocks.call).not.toHaveBeenCalledWith('diag_metrics')
      await openDiagnostic(wrapper, messages.settings.metrics.title)
      expect(mocks.call.mock.calls.filter(([command]) => command === 'diag_metrics')).toHaveLength(1)
      await vi.advanceTimersByTimeAsync(5000)
      expect(mocks.call.mock.calls.filter(([command]) => command === 'diag_metrics')).toHaveLength(2)
      await closeDiagnostic(wrapper, messages.settings.metrics.title)
      await vi.advanceTimersByTimeAsync(10000)
      expect(mocks.call.mock.calls.filter(([command]) => command === 'diag_metrics')).toHaveLength(2)
    }
    finally {
      wrapper.unmount()
      vi.useRealTimers()
    }
  })
  it.each([
    { webview: undefined, expected: 350 },
    { webview: 450, expected: 450 }
  ])('shows $expected ms using the most complete startup phase', async ({ webview, expected }) => {
    const phases = [
      { phase: 'state', count: 1, sum: 40 },
      { phase: 'total', count: 2, sum: 700 }
    ]
    if (webview !== undefined)
      phases.push({ phase: 'webview_created', count: 1, sum: webview })
    answer({
      config_get: { values: {}, overridden: [] },
      identity_get: IDENTITY,
      diag_metrics: {
        values: phases.map(({ phase, count, sum }) => ({
          key: {
            name: 'startup_duration_ms',
            labels: [
              ['phase', phase]
            ]
          },
          value: {
            kind: 'histogram',
            value: {
              bounds: [],
              buckets: [count],
              count,
              sum
            }
          }
        })),
        overflowedTotal: 0,
        maxSeriesPerMetric: 1000
      }
    })
    const wrapper = await mountPage()
    await flushPromises()
    await openDiagnostic(wrapper, messages.settings.metrics.title)
    await flushPromises()
    expect(diagnosticDrawer().text()).toContain(messages.settings.metrics.startup)
    expect(diagnosticDrawer().text()).toContain(`${expected} ms`)
    expect(diagnosticDrawer().text()).toContain(messages.settings.metrics.startupWithin)
    wrapper.unmount()
  })
  it('says when the snapshot is incomplete rather than drawing it as the whole', async () => {
    answer({
      config_get: { values: {}, overridden: [] },
      identity_get: IDENTITY,
      diag_metrics: {
        values: [
          {
            key: { name: 'host_calls_total', labels: [] },
            value: { kind: 'counter', value: 1 }
          }
        ],
        overflowedTotal: 3,
        maxSeriesPerMetric: 2
      }
    })
    const wrapper = await mountPage()
    await flushPromises()
    await openDiagnostic(wrapper, messages.settings.metrics.title)
    await flushPromises()
    expect(diagnosticDrawer().text()).toContain(messages.settings.metrics.overflow(3, 2))
    wrapper.unmount()
  })
  it('pauses metrics on hidden windows and category changes then resumes once', async () => {
    answer({
      config_get: { values: {}, overridden: [] },
      identity_get: IDENTITY
    })
    vi.useFakeTimers()
    const wrapper = await mountPage()
    const count = () => mocks.call.mock.calls.filter(([command]) => command === 'diag_metrics').length
    try {
      await flushPromises()
      await openDiagnostic(wrapper, messages.settings.metrics.title)
      expect(count()).toBe(1)
      Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'hidden' })
      document.dispatchEvent(new Event('visibilitychange'))
      await vi.advanceTimersByTimeAsync(15000)
      expect(count()).toBe(1)
      Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' })
      document.dispatchEvent(new Event('visibilitychange'))
      await flushPromises()
      expect(count()).toBe(2)
      await openCategory(wrapper, 'general')
      await vi.advanceTimersByTimeAsync(15000)
      expect(count()).toBe(2)
      await openCategory(wrapper, 'diagnostics')
      expect(count()).toBe(3)
    }
    finally {
      wrapper.unmount()
      Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' })
      vi.useRealTimers()
    }
  })
  it('discards old metric responses and never overlaps pending requests when reopened', async () => {
    answer({
      config_get: { values: {}, overridden: [] },
      identity_get: IDENTITY
    })
    const fallback = mocks.call.getMockImplementation()!
    let finish: ((value: unknown) => void) | undefined
    let requests = 0
    mocks.call.mockImplementation((command: string, args?: unknown) => {
      if (command !== 'diag_metrics')
        return fallback(command, args)
      requests++
      if (requests === 1)
        return new Promise((resolve) => { finish = resolve })
      return { ok: true, value: NO_METRICS }
    })
    vi.useFakeTimers()
    const wrapper = await mountPage()
    try {
      await flushPromises()
      await openDiagnostic(wrapper, messages.settings.metrics.title)
      await openCategory(wrapper, 'general')
      await openCategory(wrapper, 'diagnostics')
      await vi.advanceTimersByTimeAsync(20000)
      expect(requests).toBe(1)
      finish!({
        ok: true,
        value: {
          ...NO_METRICS,
          values: [
            {
              key: { name: 'old_series', labels: [] },
              value: { kind: 'counter', value: 10 }
            }
          ]
        }
      })
      await flushPromises()
      expect(requests).toBe(2)
      expect(diagnosticDrawer().text()).not.toContain('old_series')
      expect(diagnosticDrawer().text()).toContain(messages.settings.metrics.empty)
    }
    finally {
      wrapper.unmount()
      vi.useRealTimers()
    }
  })
  it('keeps diagnostic errors independent when another tool succeeds', async () => {
    answer({
      config_get: { values: {}, overridden: [] },
      identity_get: IDENTITY,
      diag_logs_tail: ['recent log']
    })
    const wrapper = await mountPage()
    try {
      await flushPromises()
      await openDiagnostic(wrapper, messages.settings.diagnostics.probesTitle)
      await diagnosticDrawer().findAll('button').find(value => value.text() === messages.settings.diagnostics.probes)!.trigger('click')
      await flushPromises()
      await openDiagnostic(wrapper, messages.settings.diagnostics.logs)
      expect(diagnosticDrawer().text()).toContain('recent log')
      await openDiagnostic(wrapper, messages.settings.diagnostics.probesTitle)
      expect(wrapper.findComponent(ErrorNotice).exists()).toBe(true)
      expect(wrapper.findComponent(ErrorNotice).props('code')).toBe('internal')
    }
    finally {
      wrapper.unmount()
    }
  })
})
