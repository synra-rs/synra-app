<template>
  <AppDialog :open="visible" :width="640" :title="plugin.title" :closable="canClose" :mask-closable="canClose" :keyboard="canClose" drawer @cancel="close" @closed="finishClose">
    <div class="stack gap-4">
      <div class="row-between flex-wrap gap-2">
        <span class="text-base text-ink-dim">{{ messages.plugins.states[plugin.state as keyof typeof messages.plugins.states] ?? plugin.state }}</span>
        <div class="row gap-2">
          <AButton v-if="plugin.hasUi" :disabled="busy" @click="library.open(plugin)">
            {{ messages.plugins.openAction }}
          </AButton>
          <PluginActionMenu :plugin="plugin" :disabled="busy" @action="action" />
        </div>
      </div>
      <ErrorNotice v-if="library.errors[plugin.pluginId]" :code="library.errors[plugin.pluginId]!.code" :detail="library.errors[plugin.pluginId]!.detail" :actions="library.errors[plugin.pluginId]!.actions" />
      <ATabs v-model:active-key="tab">
        <ATabPane key="overview" :tab="messages.plugins.workflow.overview">
          <div class="mb-4 pb-3 border-b border-line row-between gap-3 min-h-11">
            <span class="text-base">{{ messages.plugins.enableLabel(plugin.title) }}</span>
            <PluginEnableSwitch :plugin="plugin" :library="library" />
          </div>
          <PluginOverview :plugin="plugin" />
          <AButton v-if="plugin.state === 'faulted'" class="mt-4" :disabled="busy" @click="library.retry(plugin)">
            {{ messages.plugins.retry }}
          </AButton>
        </ATabPane>
        <ATabPane key="permissions" :tab="messages.plugins.workflow.permissions">
          <PluginPermissions :plugin="plugin" />
        </ATabPane>
        <ATabPane key="audit" :tab="messages.plugins.audit.title">
          <PluginAudit :plugin-id="plugin.pluginId" :active="tab === 'audit'" />
        </ATabPane>
      </ATabs>
    </div>
  </AppDialog>
  <PluginSync ref="sync" triggerless :plugin="plugin" :operations="library.operations" />
  <PluginInstallConsent v-if="plugin.state === 'awaiting_consent'" :plugin="plugin" :library="library" @close="close" />
  <PluginReload v-if="reloading" :plugin="plugin" :library="library" @close="reloading = false" />
</template>

<script setup lang="ts">
import type { PluginSnapshot } from '@synra/protocol'
import type { PluginLibrary } from '../../features/plugins/library'
import type { PluginMenuAction } from '../../features/plugins/menu'
import { Button as AButton, TabPane as ATabPane, Tabs as ATabs } from 'ant-design-vue'
import { computed, ref, watch } from 'vue'
import { useAnimatedDialog } from '../../composables/use-animated-dialog'
import { messages } from '../../messages'
import AppDialog from '../AppDialog.vue'
import ErrorNotice from '../ErrorNotice.vue'
import PluginActionMenu from './plugin-action-menu.vue'
import PluginAudit from './plugin-audit.vue'
import PluginEnableSwitch from './plugin-enable-switch.vue'
import PluginInstallConsent from './plugin-install-consent.vue'
import PluginOverview from './plugin-overview.vue'
import PluginPermissions from './plugin-permissions.vue'
import PluginReload from './plugin-reload.vue'
import PluginSync from './plugin-sync.vue'

const props = defineProps<{ plugin: PluginSnapshot, library: PluginLibrary, initialTab?: string }>()
const emit = defineEmits<{ close: [], remove: [plugin: PluginSnapshot] }>()
const tab = ref(props.initialTab || 'overview')
watch(() => props.initialTab, value => tab.value = value || 'overview')
const reloading = ref(false)
const sync = ref<InstanceType<typeof PluginSync>>()
const operation = computed(() => props.library.operations.busy.get(props.plugin.pluginId))
const busy = computed(() => operation.value !== undefined)
const canClose = computed(() => !busy.value || operation.value === 'syncPlan' || operation.value === 'syncRun')
const { visible, close, finishClose } = useAnimatedDialog(20, () => emit('close'), {
  canClose: () => canClose.value
})
function action(key: PluginMenuAction): void {
  switch (key) {
    case 'check':
      void props.library.checkUpdate(props.plugin)
      break
    case 'update':
      void props.library.update(props.plugin)
      break
    case 'sync':
      void sync.value?.show()
      break
    case 'reload':
      reloading.value = true
      break
    case 'audit':
      tab.value = 'audit'
      break
    case 'remove':
      emit('remove', props.plugin)
      break
  }
}
</script>
