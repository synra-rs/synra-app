import type { PluginSnapshot } from '@synra/protocol'

export function canOpenPlugin(plugin: PluginSnapshot): boolean {
  return plugin.hasUi && plugin.enabled && plugin.state !== 'awaiting_consent'
    && plugin.state !== 'unreadable' && plugin.state !== 'faulted'
}
