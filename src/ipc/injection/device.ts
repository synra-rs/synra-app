import type {
  ClientFeature,
  DeviceNamespace,
  DeviceTarget,
  EventNamespace,
  PickOptions
} from '@synra/client'
import type { DeviceId, PluginDevicesChanged } from '@synra/protocol'

import type { InjectionContext } from './context'
import { BACKED } from './capabilities'
import { asSynraError, invalidArgument, unsupported } from './errors'
import { decodeDevices, DEVICE_TOPIC } from './event/decode'

/** The device namespace, over the bridge and the event namespace it reports changes through. */
export function createDeviceNamespace(
  context: InjectionContext,
  event: EventNamespace
): DeviceNamespace {
  return {
    list: async (): Promise<DeviceTarget[]> => {
      const targets = await context.bridge
        .invoke('plugin_ui_rpc', { token: context.token, method: 'device.list', args: {} })
        // ★ A kernel refusal stays a refusal.
        //
        // Swallowing it and returning an empty list would be the worst of both: the author's `try` never fires, the
        // picker shows "no devices", and the real reason — a refused token, a wedged store — is nowhere.
        .catch((reason: unknown) => {
          throw asSynraError(reason)
        })
      return decodeDevices(targets)
    },
    pluginStatus: async (deviceId, capability) => {
      const status = await context.bridge.invoke('plugin_ui_rpc', {
        token: context.token,
        method: 'device.pluginStatus',
        args: { deviceId, capability }
      }).catch((reason: unknown) => {
        throw asSynraError(reason)
      })
      switch (status) {
        case 'missing':
        case 'awaitingConsent':
        case 'disabled':
        case 'permissionRequired':
        case 'enabled':
          return status
        default:
          throw invalidArgument('Invalid peer plugin status')
      }
    },
    openPluginSync: async (deviceId) => {
      await context.bridge.invoke('plugin_ui_rpc', {
        token: context.token,
        method: 'device.openPluginSync',
        args: { deviceId }
      }).catch((reason: unknown) => {
        throw asSynraError(reason)
      })
    },
    send: async () => {
      throw unsupported('device.send')
    },
    broadcast: async () => {
      throw unsupported('device.broadcast')
    },
    onChange: (handler, options) =>
      event.subscribe<PluginDevicesChanged>(DEVICE_TOPIC, payload => handler([...payload.devices]), options),
    // ★ Exists and refuses, on purpose.
    //
    // The library's own comment: an author who calls a missing method gets `TypeError: not a function`, which names
    // neither side and cannot be handled. A refused method is an ordinary `catch`.
    pick: async (_options?: PickOptions): Promise<DeviceId | null> => {
      throw unsupported('device.pick')
    },
    // ★ Derived from the same table `hostSupports` reads.
    supported: (Object.keys(BACKED) as ClientFeature[]).filter(feature => BACKED[feature] === true)
  }
}
