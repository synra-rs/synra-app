<template>
  <PluginSync
    v-if="request && plugin"
    triggerless
    :plugin="plugin"
    :device-id="request.deviceId"
    :operations="operations"
    @closed="request = undefined"
  />
</template>

<script setup lang="ts">
import { computed, defineAsyncComponent, onMounted, onScopeDispose, shallowRef, watch } from 'vue'
import { kernel } from '../app/kernel'
import { usePluginOperations } from '../features/plugins/operations'
import { usePluginsStore } from '../stores/plugins'

const PluginSync = defineAsyncComponent(() => import('./plugins/plugin-sync.vue'))
const plugins = usePluginsStore()
const operations = usePluginOperations()
const request = shallowRef<{ pluginId: string, deviceId: string }>()
const plugin = computed(() => request.value && plugins.plugin(request.value.pluginId))
let disposed = false
let stop: (() => void) | undefined

function receive(value: unknown): void {
  // Never replace the destination while a confirmation is open.
  if (disposed || request.value || typeof value !== 'object' || !value || !('deviceId' in value) || !('pluginId' in value))
    return
  const { pluginId, deviceId } = value
  if (typeof pluginId !== 'string' || typeof deviceId !== 'string' || !deviceId || !plugins.plugin(pluginId) || operations.busy.has(pluginId))
    return
  request.value = { pluginId, deviceId }
}

watch(plugin, (current) => {
  if (!current)
    request.value = undefined
})

onMounted(async () => {
  try {
    const unsubscribe = await kernel.subscribe('synra-plugin-sync', receive)
    if (disposed)
      unsubscribe()
    else
      stop = unsubscribe
  }
  catch (error) {
    console.warn('Synra plugin sync listener', error)
  }
})

onScopeDispose(() => {
  disposed = true
  stop?.()
})
</script>
