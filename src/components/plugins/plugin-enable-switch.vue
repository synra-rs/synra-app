<template>
  <ASwitch
    :aria-label="messages.plugins.enableLabel(plugin.title)"
    :checked="plugin.enabled"
    :loading="operation === 'toggle'"
    :disabled="operation !== undefined"
    @change="value => library.toggle(plugin, value === true)"
  />
</template>

<script setup lang="ts">
import type { PluginSnapshot } from '@synra/protocol'
import type { PluginLibrary } from '../../features/plugins/library'
import { Switch as ASwitch } from 'ant-design-vue'
import { computed } from 'vue'
import { messages } from '../../messages'

const props = defineProps<{ plugin: PluginSnapshot, library: PluginLibrary }>()
const operation = computed(() => props.library.operations.busy.get(props.plugin.pluginId))
</script>
