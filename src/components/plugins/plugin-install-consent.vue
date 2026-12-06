<template>
  <AppDialog :open="visible" :width="560" :title="messages.plugins.workflow.installConsentTitle" :closable="!busy" :mask-closable="!busy" :keyboard="!busy" @cancel="close" @closed="finishClose">
    <div class="stack gap-4">
      <div class="stack gap-1">
        <h3 class="text-lg font-semibold m-0">
          {{ plugin.title }}
        </h3>
        <p v-if="plugin.description" class="text-base m-0">
          {{ plugin.description }}
        </p>
        <p class="text-sm text-ink-dim font-mono m-0 break-all">
          {{ plugin.pluginId }} · {{ plugin.version }} · {{ plugin.publisher }}
        </p>
      </div>
      <div class="stack gap-2">
        <h4 class="text-base font-medium m-0">
          {{ messages.plugins.workflow.requestedPermissions }}
        </h4>
        <ul v-if="capabilities.length" class="synra-list m-0 px-3 py-0 list-none border border-line rounded-surface bg-surface">
          <li v-for="capability in capabilities" :key="capability" class="synra-row stack gap-1">
            <span class="text-base">{{ capabilityPurpose(capability) }}</span>
            <code class="text-sm text-ink-dim select-text break-all">{{ capability }}</code>
          </li>
        </ul>
        <p v-else class="text-base text-ink-dim m-0">
          {{ messages.plugins.preview.none }}
        </p>
      </div>
      <ErrorNotice v-if="error" :code="error.code" :detail="error.detail" :actions="error.actions?.filter(action => action.kind !== 'retry')" />
    </div>
    <template #footer>
      <button type="button" data-variant="danger" class="synra-button" :disabled="busy" @click="reject">
        {{ messages.plugins.workflow.rejectInstall }}
      </button>
      <button type="button" data-variant="primary" class="synra-button" :aria-busy="busy" :disabled="busy" @click="accept">
        {{ capabilities.length ? messages.plugins.workflow.acceptInstall : messages.plugins.workflow.allowRun }}
      </button>
    </template>
  </AppDialog>
</template>

<script setup lang="ts">
import type { PluginSnapshot } from '@synra/protocol'
import type { Failure } from '../../features/plugins/actions'
import type { PluginLibrary } from '../../features/plugins/library'
import { computed, ref } from 'vue'
import { kernel } from '../../app/kernel'
import { useAnimatedDialog } from '../../composables/use-animated-dialog'
import { decide } from '../../features/plugins/actions'
import { capabilityPurpose } from '../../features/plugins/capabilities'
import { messages } from '../../messages'
import { usePluginsStore } from '../../stores/plugins'
import AppDialog from '../AppDialog.vue'
import ErrorNotice from '../ErrorNotice.vue'

const props = defineProps<{ plugin: PluginSnapshot, library: PluginLibrary }>()
const emit = defineEmits<{ close: [], approved: [pluginId: string] }>()
const store = usePluginsStore()
const capabilities = computed(() => [
  ...new Set(props.plugin.requested ?? [])
])
const busy = computed(() => props.library.operations.busy.has(props.plugin.pluginId))
const error = ref<Failure>()
const { visible, close, leave, finishClose } = useAnimatedDialog(80, () => emit('close'), {
  canClose: () => !busy.value
})

async function accept(): Promise<void> {
  error.value = undefined
  const previous = store.plugin(props.plugin.pluginId)
  const answer = await props.library.operations.run(props.plugin.pluginId, 'consent', () => decide(kernel, props.plugin.pluginId, capabilities.value))
  if (!answer)
    return
  if (!answer.ok) {
    error.value = answer.failure
    return
  }
  leave(() => {
    if (store.plugin(props.plugin.pluginId) === previous)
      store.upsert(answer.value)
    emit('approved', answer.value.pluginId)
  })
}

async function reject(): Promise<void> {
  error.value = undefined
  const removed = await props.library.remove(props.plugin, false)
  if (removed)
    close()
}
</script>
