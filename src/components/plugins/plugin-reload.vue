<template>
  <AppDialog :open="visible" :over-drawer="!!parentLayer" :width="440" :title="messages.plugins.workflow.reloadTitle" :closable="!busy" :mask-closable="!busy" :keyboard="!busy" @cancel="close" @closed="finishClose">
    <div class="stack gap-4">
      <p class="text-base m-0">
        {{ messages.plugins.workflow.reloadDetail(plugin.title) }}
      </p>
      <p class="text-sm text-ink-dim font-mono m-0 break-all">
        {{ messages.plugins.workflow.reloadSource(plugin.pluginId) }}
      </p>
      <label class="row gap-2 min-h-11 items-center">
        <input v-model="removeData" type="checkbox" :disabled="busy">
        {{ messages.plugins.removeDeleteData }}
      </label>
      <ErrorNotice v-if="error" :code="error.code" :detail="error.detail" :actions="error.actions?.filter(action => action.kind !== 'retry')" />
      <div class="row flex-wrap gap-2 justify-end">
        <button type="button" class="synra-button" :disabled="busy" @click="close">
          {{ messages.plugins.workflow.cancel }}
        </button>
        <button type="button" data-variant="primary" class="synra-button" :aria-busy="busy" :disabled="busy" @click="reload">
          {{ messages.plugins.workflow.reloadAction }}
        </button>
      </div>
    </div>
  </AppDialog>
</template>

<script setup lang="ts">
import type { PluginSnapshot } from '@synra/protocol'
import type { Failure } from '../../features/plugins/actions'
import type { PluginLibrary } from '../../features/plugins/library'
import { computed, ref } from 'vue'
import { useAnimatedDialog } from '../../composables/use-animated-dialog'
import { messages } from '../../messages'
import AppDialog from '../AppDialog.vue'
import ErrorNotice from '../ErrorNotice.vue'

const props = defineProps<{ plugin: PluginSnapshot, library: PluginLibrary, parentLayer?: symbol }>()
const emit = defineEmits<{ close: [] }>()
const removeData = ref(false)
const error = ref<Failure>()
const busy = computed(() => props.library.operations.busy.has(props.plugin.pluginId))
const { visible, close, finishClose } = useAnimatedDialog(70, () => emit('close'), {
  canClose: () => !busy.value,
  layer: { parent: props.parentLayer }
})

async function reload(): Promise<void> {
  error.value = undefined
  if (await props.library.reloadLocal(props.plugin, removeData.value))
    close()
  else
    error.value = props.library.errors[props.plugin.pluginId]
}
</script>
