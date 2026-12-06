<template>
  <ControlledSwitch
    :label="messages.plugins.enableLabel(plugin.title)"
    :checked="plugin.enabled"
    :busy="operation === 'toggle'"
    :disabled="operation !== undefined"
    @change="value => library.toggle(plugin, value)"
  />
</template>

<script setup lang="ts">
import type { PluginSnapshot } from '@synra/protocol'
import type { PluginLibrary } from '../../features/plugins/library'
import { computed } from 'vue'
import { messages } from '../../messages'
import ControlledSwitch from '../ControlledSwitch.vue'

const props = defineProps<{ plugin: PluginSnapshot, library: PluginLibrary }>()
const operation = computed(() => props.library.operations.busy.get(props.plugin.pluginId))
</script>
