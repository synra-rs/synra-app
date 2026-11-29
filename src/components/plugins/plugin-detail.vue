<template>
  <AppDialog :open="visible" :width="640" :title="plugin.title" :closable="canClose" :mask-closable="canClose" :keyboard="canClose" drawer @cancel="close" @closed="finishClose">
    <div class="stack gap-4">
      <div class="row-between flex-wrap gap-2">
        <span class="text-base text-ink-dim">{{ messages.plugins.states[plugin.state as keyof typeof messages.plugins.states] ?? plugin.state }}</span>
        <div class="row gap-2">
          <AButton v-if="canOpenPlugin(plugin)" type="primary" :loading="operation === 'open'" :disabled="busy" @click="library.open(plugin)">
            {{ messages.plugins.openAction }}
          </AButton>
          <AButton v-else-if="plugin.state === 'disabled'" type="primary" :loading="operation === 'toggle'" :disabled="busy" @click="library.toggle(plugin, true)">
            {{ messages.plugins.workflow.enableAction }}
          </AButton>
          <AButton v-if="plugin.hasUi" type="text" class="synra-icon-button touch-row-action" :aria-label="favoriteLabel" :title="favoriteLabel" :aria-pressed="isFavorite" @click="favorites.toggle(plugin.pluginId)">
            <span :class="isFavorite ? 'i-carbon-star-filled' : 'i-carbon-star'" aria-hidden="true" />
          </AButton>
          <PluginActionMenu :plugin="plugin" :disabled="busy" @action="action" />
        </div>
      </div>
      <ErrorNotice v-if="library.errors[plugin.pluginId]" :code="library.errors[plugin.pluginId]!.code" :detail="library.errors[plugin.pluginId]!.detail" :actions="library.errors[plugin.pluginId]!.actions" />
      <ATabs v-model:active-key="tab">
        <ATabPane key="overview" :tab="messages.plugins.workflow.overview">
          <div v-if="plugin.state !== 'disabled' && plugin.state !== 'awaiting_consent'" class="mb-4 pb-3 border-b border-line row-between gap-3 min-h-11">
            <span class="text-base">{{ messages.plugins.enableLabel(plugin.title) }}</span>
            <PluginEnableSwitch :plugin="plugin" :library="library" />
          </div>
          <PluginOverview :plugin="plugin" />
          <p v-if="plugin.hybrid" class="text-sm text-ink-dim mb-0 mt-3">
            {{ messages.plugins.workflow.peerSetup }}
          </p>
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
  <PluginInstallConsent v-if="consentOpen" :plugin="plugin" :library="library" @close="close" @approved="reviewed" />
  <PluginReload v-if="reloading" :plugin="plugin" :library="library" @close="reloading = false" />
</template>

<script setup lang="ts">
import type { PluginSnapshot } from '@synra/protocol'
import type { PluginLibrary } from '../../features/plugins/library'
import type { PluginMenuAction } from '../../features/plugins/menu'
import { Button as AButton, TabPane as ATabPane, Tabs as ATabs } from 'ant-design-vue'
import { computed, ref, watch } from 'vue'
import { useAnimatedDialog } from '../../composables/use-animated-dialog'
import { canOpenPlugin } from '../../features/plugins/availability'
import { messages } from '../../messages'
import { useFavoritePluginsStore } from '../../stores/favorite-plugins'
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
const favorites = useFavoritePluginsStore()
const isFavorite = computed(() => favorites.ids.includes(props.plugin.pluginId))
const favoriteLabel = computed(() => isFavorite.value
  ? messages.plugins.workflow.unfavorite
  : messages.plugins.workflow.favorite)
const tab = ref(props.initialTab || 'overview')
watch(() => props.initialTab, value => tab.value = value || 'overview')
const reloading = ref(false)
const consentOpen = ref(props.plugin.state === 'awaiting_consent')
watch(() => props.plugin.state, (state) => {
  if (state === 'awaiting_consent')
    consentOpen.value = true
})
const sync = ref<InstanceType<typeof PluginSync>>()
const operation = computed(() => props.library.operations.busy.get(props.plugin.pluginId))
const busy = computed(() => operation.value !== undefined)
const canClose = computed(() => !busy.value || operation.value === 'syncPlan' || operation.value === 'syncRun')
const { visible, close, finishClose } = useAnimatedDialog(20, () => emit('close'), {
  canClose: () => canClose.value
})
function reviewed(): void {
  consentOpen.value = false
  tab.value = 'overview'
}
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
