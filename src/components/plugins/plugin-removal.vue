<template>
  <AppDialog v-slot="{ isDrawer }" :open="visible" :width="440" :title="messages.plugins.removeTitle" :closable="!busy" :mask-closable="!busy" :keyboard="!busy" @cancel="close" @closed="finishClose">
    <div class="stack gap-4">
      <p class="text-base m-0">
        {{ messages.plugins.removeDetail(plugin.title) }}
      </p>
      <p class="text-sm text-ink-dim font-mono m-0 break-all">
        {{ messages.plugins.removeDataPath(plugin.dataPath) }}
      </p>
      <ACheckbox v-model:checked="removeData" :disabled="busy">
        {{ messages.plugins.removeDeleteData }}
      </ACheckbox>
      <ErrorNotice v-if="library.errors[plugin.pluginId]" :code="library.errors[plugin.pluginId]!.code" :actions="library.errors[plugin.pluginId]!.actions?.filter(action => action.kind !== 'retry')" />
      <div class="row gap-2 justify-end">
        <AButton v-if="!isDrawer" :disabled="busy" @click="close">
          {{ messages.plugins.workflow.cancel }}
        </AButton>
        <AButton type="primary" danger :loading="busy" @click="remove">
          {{ messages.plugins.removeAction }}
        </AButton>
      </div>
    </div>
  </AppDialog>
</template>

<script setup lang="ts">
import type { PluginSnapshot } from '@synra/protocol'
import type { PluginLibrary } from '../../features/plugins/library'
import { Button as AButton, Checkbox as ACheckbox } from 'ant-design-vue'
import { computed, ref } from 'vue'
import { useAnimatedDialog } from '../../composables/use-animated-dialog'
import { messages } from '../../messages'
import AppDialog from '../AppDialog.vue'
import ErrorNotice from '../ErrorNotice.vue'

const props = defineProps<{ plugin: PluginSnapshot, library: PluginLibrary }>()
const emit = defineEmits<{ close: [] }>()
const removeData = ref(false)
const busy = computed(() => props.library.operations.busy.has(props.plugin.pluginId))
const { visible, close, finishClose } = useAnimatedDialog(60, () => emit('close'), {
  canClose: () => !busy.value
})
async function remove(): Promise<void> {
  if (await props.library.remove(props.plugin, removeData.value))
    close()
}
</script>
