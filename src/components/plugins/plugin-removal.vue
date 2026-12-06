<template>
  <AppDialog :open="visible" :over-drawer="!!parentLayer" :width="440" :title="messages.plugins.removeTitle" :closable="!busy" :mask-closable="!busy" :keyboard="!busy" @cancel="close" @closed="finishClose">
    <div class="stack gap-4">
      <p class="text-base m-0">
        {{ messages.plugins.removeDetail(plugin.title) }}
      </p>
      <p class="text-sm text-ink-dim font-mono m-0 break-all">
        {{ messages.plugins.removeDataPath(plugin.dataPath) }}
      </p>
      <label class="row gap-2 min-h-11 items-center">
        <input v-model="removeData" type="checkbox" :disabled="busy">
        {{ messages.plugins.removeDeleteData }}
      </label>
      <ErrorNotice v-if="library.errors[plugin.pluginId]" :code="library.errors[plugin.pluginId]!.code" :actions="library.errors[plugin.pluginId]!.actions?.filter(action => action.kind !== 'retry')" />
      <div class="row flex-wrap gap-2 justify-end">
        <button type="button" class="synra-button" :disabled="busy" @click="close">
          {{ messages.plugins.workflow.cancel }}
        </button>
        <button type="button" data-variant="danger" class="synra-button" :aria-busy="busy" :disabled="busy" @click="remove">
          {{ messages.plugins.removeAction }}
        </button>
      </div>
    </div>
  </AppDialog>
</template>

<script setup lang="ts">
import type { PluginSnapshot } from '@synra/protocol'
import type { PluginLibrary } from '../../features/plugins/library'
import { computed, ref } from 'vue'
import { useAnimatedDialog } from '../../composables/use-animated-dialog'
import { messages } from '../../messages'
import AppDialog from '../AppDialog.vue'
import ErrorNotice from '../ErrorNotice.vue'

const props = defineProps<{ plugin: PluginSnapshot, library: PluginLibrary, parentLayer?: symbol | undefined }>()
const emit = defineEmits<{ close: [] }>()
const removeData = ref(false)
const busy = computed(() => props.library.operations.busy.has(props.plugin.pluginId))
const { visible, close, finishClose } = useAnimatedDialog(60, () => emit('close'), {
  canClose: () => !busy.value,
  layer: { parent: props.parentLayer }
})
async function remove(): Promise<void> {
  if (await props.library.remove(props.plugin, removeData.value))
    close()
}
</script>
