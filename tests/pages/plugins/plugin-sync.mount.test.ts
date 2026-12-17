// @vitest-environment jsdom
import type { PluginSnapshot, SyncPlanDto, SyncReport } from '@synra/protocol'
import { DOMWrapper, flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { reactive } from 'vue'

import PluginSync from '@/components/plugins/plugin-sync.vue'
import { finishDialogExit } from '../../components/dialog-motion.testkit'

const { call } = vi.hoisted(() => ({
  call: vi.fn()
}))
vi.mock('@/app/kernel', () => ({
  kernel: { call }
}))

type PluginProps = InstanceType<typeof PluginSync>['$props']
beforeEach(() => setActivePinia(createPinia()))

/**
 * `PluginSync` had no test.
 *
 * It is the one place in the plugin page with a real asynchronous lifecycle — open reads a plan, send runs it, and both
 * carry a revision number so a response that arrives after the panel moved on is dropped. None of that is observable
 * by looking at the screen, and every branch of it is silent when it works.
 *
 * The awkward cases are the ones that matter: a response arriving after the plugin's version changed, a close during
 * a send, and the focus handover. A happy-path test would pass just as well with all three removed.
 */

const PLAN: SyncPlanDto = {
  targets: [
    {
      deviceId: 'd1',
      displayName: 'Pixel 8',
      online: true,
      needsArtifact: true
    },
    {
      deviceId: 'd2',
      displayName: 'Tablet',
      online: false,
      needsArtifact: false
    }
  ]
} as unknown as SyncPlanDto

/** The smallest object that satisfies how the component uses `operations`. */
type RunOperation = (id: string, kind: string, invoke?: () => Promise<unknown>) => Promise<unknown>

function operations(run: RunOperation) {
  return {
    busy: new Map<string, string>(),
    run
  } as unknown as PluginProps['operations']
}

function snapshot(overrides: Partial<PluginSnapshot> = {}): PluginSnapshot {
  return {
    pluginId: 'demo',
    title: 'Demo',
    version: '1.0.0',
    localSource: false,
    state: 'running',
    enabled: true,
    hasUi: false,
    requested: [],
    granted: [],
    ...overrides
  } as PluginSnapshot
}

afterEach(() => {
  vi.restoreAllMocks()
})

async function mountSync(run: RunOperation) {
  const wrapper = mount(PluginSync, {
    props: {
      plugin: snapshot(),
      operations: operations(run)
    },
    attachTo: document.body
  })
  await flushPromises()
  return wrapper
}

it('sends to exactly the selected eligible devices', async () => {
  const online = PLAN.targets[0]!
  const selected = { ...online, deviceId: 'd3', displayName: 'Work PC' }
  const offline = { ...online, deviceId: 'd4', online: false }
  const plan = {
    ...PLAN,
    targets: [online, selected, offline]
  }
  call.mockResolvedValue({
    ok: true,
    value: { updated: 1, unchanged: 0, failures: [] }
  })
  const wrapper = await mountSync(async (_id, kind, invoke) => kind === 'syncPlan'
    ? { ok: true, value: plan }
    : invoke?.())
  try {
    await wrapper.get('button').trigger('click')
    await flushPromises()
    const body = new DOMWrapper(document.body)
    const targets = body.get('[data-sync-targets]').findAll('input[type="checkbox"]')
    expect(targets).toHaveLength(2)
    expect(targets.every(target => !(target.element as HTMLInputElement).checked)).toBe(true)
    await targets[1]!.setValue(true)
    const submit = body.findAll('button').find(button => button.text() === 'Sync to 1 device')!
    await submit.trigger('click')
    await flushPromises()
    expect(call).toHaveBeenCalledWith('plugins_sync_run', {
      plan: {
        ...plan,
        targets: [selected]
      }
    })
    expect(body.get('[data-sync-targets]').text()).toContain('Sync complete')
  }
  finally {
    wrapper.unmount()
    call.mockReset()
  }
})

it('reads the plan when it opens, and offers to send when a target needs the artifact', async () => {
  const run = vi.fn(async (_id: string, kind: string) =>
    kind === 'syncPlan'
      ? { ok: true, value: PLAN }
      : { ok: true, value: {} }
  )
  const wrapper = await mountSync(run)
  try {
    await wrapper.find('button').trigger('click')
    await flushPromises()

    expect(run.mock.calls[0]?.slice(0, 2), 'the plan was not read').toEqual(['demo', 'syncPlan'])
    const targets = new DOMWrapper(document.body).find('[data-sync-targets]')
    expect(targets.exists(), 'the plan was not rendered').toBe(true)
    expect(targets.text()).toContain('Pixel 8')
    expect(targets.text()).toContain('Plugin status unknown')
    expect(targets.text().split('Needs plugin files')).toHaveLength(2)
    // One online target needs the artifact, so sending is meaningful.
    const start = new DOMWrapper(document.body).findAll('button').find(button => button.text() === 'Sync to 1 device')
    expect(start).toBeDefined()
    expect(start?.attributes('disabled'), 'send should be offered when a target needs the artifact').toBeUndefined()
  }
  finally {
    wrapper.unmount()
  }
})

it('does not offer to send when no online target needs anything', async () => {
  // The plan is readable but there is nothing to do: sending would be a round trip that changes nothing.
  const run = vi.fn(async () => ({
    ok: true,
    value: {
      targets: [
        {
          deviceId: 'd1',
          displayName: 'Pixel 8',
          online: true,
          setup: 'disabled',
          needsArtifact: false
        }
      ]
    }
  }))
  const wrapper = await mountSync(run)
  try {
    await wrapper.find('button').trigger('click')
    await flushPromises()

    const start = new DOMWrapper(document.body).findAll('button').find(button => button.text() === 'Start sync')
    expect(document.body.textContent).toContain('Enable the plugin on this device.')
    expect(start, 'the send button should still be on screen').toBeDefined()
    expect(start!.attributes('disabled'), 'send must be disabled when nothing needs the artifact').toBeDefined()
  }
  finally {
    wrapper.unmount()
  }
})

it('drops a plan that arrives after the plugin version changed', async () => {
  // ★ The panel is open on 1.0.0 and a plan is in flight. The plugin updates to 2.0.0 before the answer lands — the
  //   answer describes a version that is no longer installed. Applying it would show "up to date" for the wrong build.
  let resolvePlan: ((value: unknown) => void) | undefined
  const run = vi.fn(async (_id: string, kind: string) => {
    if (kind !== 'syncPlan')
      return { ok: true, value: {} }
    return new Promise((resolve) => {
      resolvePlan = resolve
    })
  })
  const wrapper = await mountSync(run)
  try {
    await wrapper.find('button').trigger('click')
    await flushPromises()

    await wrapper.setProps({
      plugin: snapshot({ version: '2.0.0' })
    })
    await flushPromises()

    resolvePlan?.({ ok: true, value: PLAN })
    await flushPromises()

    expect(new DOMWrapper(document.body).find('[data-sync-targets]').exists(), 'a plan for the old version was applied').toBe(false)
    // The reader is told why there is nothing to trust rather than being shown an empty panel.
    expect(document.body.textContent).toContain('Refresh')
  }
  finally {
    wrapper.unmount()
  }
})

it('closes during a send and shows the result when reopened', async () => {
  const busy = reactive(new Map<string, string>())
  let resolveSend!: (report: SyncReport) => void
  const pending = new Promise<SyncReport>((resolve) => {
    resolveSend = resolve
  })
  const run = vi.fn(async (_id: string, kind: string) => {
    if (kind === 'syncPlan')
      return { ok: true, value: PLAN }
    busy.set('demo', 'syncRun')
    try {
      return {
        ok: true,
        value: await pending
      }
    }
    finally {
      busy.delete('demo')
    }
  })
  const wrapper = mount(PluginSync, {
    props: {
      plugin: snapshot(),
      operations: { busy, run } as unknown as PluginProps['operations']
    },
    attachTo: document.body
  })
  try {
    await flushPromises()
    const trigger = wrapper.get('button')
    await trigger.trigger('click')
    await flushPromises()

    const body = new DOMWrapper(document.body)
    const start = body.findAll('button').find(button => button.text() === 'Sync to 1 device')!
    await start.trigger('click')
    await flushPromises()

    const modal = wrapper.findComponent({ name: 'AppDialog' })
    expect(busy.get('demo')).toBe('syncRun')
    expect(modal.props('closable')).toBe(true)
    expect(modal.props('maskClosable')).toBe(true)
    expect(modal.props('keyboard')).toBe(true)
    const close = body.findAll('button').find(button => button.text() === 'Close')!
    await close.trigger('click')
    expect(modal.props('open')).toBe(false)

    resolveSend({ updated: 1, unchanged: 1, failures: [] })
    await flushPromises()
    expect(modal.props('open')).toBe(false)
    await finishDialogExit(wrapper)
    await trigger.trigger('click')
    await flushPromises()
    expect(modal.props('open')).toBe(true)
    expect(body.find('[data-sync-report]').exists()).toBe(true)
    expect(run.mock.calls.map(([, kind]) => kind)).toEqual(['syncPlan', 'syncRun'])
  }
  finally {
    wrapper.unmount()
  }
})
