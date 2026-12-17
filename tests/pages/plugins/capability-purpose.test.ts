import { afterEach, expect, it } from 'vitest'
import { setLocalePreference } from '@/app/locale'
import { capabilityPurpose } from '@/features/plugins/capabilities'
import { messages } from '@/messages'

afterEach(() => setLocalePreference('system'))

it.each(['en', 'zh-CN'] as const)('describes controller permissions in %s without overstating narrower grants', (locale) => {
  setLocalePreference(locale)
  const workflow = messages.plugins.workflow
  const capabilities = [
    'device:list',
    'device:send:*',
    'device:input',
    'platform:control-pointer',
    'platform:simulate-keys',
    'action:declare:touchpad',
    'event:emit:_plugin.@synra-plugin/hotkey.ready',
    'event:subscribe:_plugin.@synra-plugin/hotkey.*',
    'log:*'
  ]
  for (const cap of capabilities)
    expect(capabilityPurpose(cap)).not.toBe(workflow.permissionUnknown)
  expect(capabilityPurpose('device:send:*')).toBe(workflow.capabilities['device:send:*'])
  expect(capabilityPurpose('device:send:pc')).toBe(workflow.capabilities['device:send'])
  expect(capabilityPurpose('device:other')).toBe(workflow.permissionUnknown)
})
