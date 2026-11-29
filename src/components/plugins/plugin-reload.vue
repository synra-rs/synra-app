<template>
  <AppDialog v-slot="{ isDrawer }" :open="visible" :width="440" :title="messages.plugins.workflow.reloadTitle" :closable="!busy" :mask-closable="!busy" :keyboard="!busy" @cancel="close" @closed="finishClose">
    <div class="stack gap-4">
      <p class="text-base m-0">
        {{ messages.plugins.workflow.reloadDetail(plugin.title) }}
      </p>
      <p class="text-sm text-ink-dim font-mono m-0 break-all">
        {{ messages.plugins.workflow.reloadSource(plugin.pluginId) }}
      </p>
      <ACheckbox v-model:checked="removeData" :disabled="busy">
        {{ messages.plugins.removeDeleteData }}
      </ACheckbox>
      <ErrorNotice v-if="error" :code="error.code" :detail="error.detail" :actions="error.actions?.filter(action => action.kind !== 'retry')" />
      <div class="row gap-2 justify-end">
        <AButton v-if="!isDrawer" :disabled="busy" @click="close">
          {{ messages.plugins.workflow.cancel }}
        </AButton>
        <AButton type="primary" :loading="busy" @click="reload">
          {{ messages.plugins.workflow.reloadAction }}
        </AButton>
      </div>
    </div>
  </AppDialog>
</template>

<script setup lang="ts">
import type { PluginSnapshot } from '@synra/protocol'
import type { Failure } from '../../features/plugins/actions'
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
const error = ref<Failure>()
const busy = computed(() => props.library.operations.busy.has(props.plugin.pluginId))
const { visible, close, finishClose } = useAnimatedDialog(70, () => emit('close'), {
  canClose: () => !busy.value
})

async function reload(): Promise<void> {
  error.value = undefined
  if (await props.library.reloadLocal(props.plugin, removeData.value))
    close()
  else
    error.value = props.library.errors[props.plugin.pluginId]
}
</script>
