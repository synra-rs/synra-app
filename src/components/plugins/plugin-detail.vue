<style scoped>
:global(.plugin-detail-dialog .app-dialog__body) {
  display: flex;
  flex-direction: column;
  padding-block-end: 0;
  overflow: hidden;
  overflow: clip;
}

:global(.plugin-detail-dialog.app-dialog--bottom .app-dialog__panel) {
  height: min(44rem, calc(100vh - 1.5rem));
  height: min(44rem, calc(100dvh - 1.5rem));
}

.plugin-detail-content {
  flex: 1;
  min-height: 0;
}

.plugin-detail-content > :not(.page-tabs) {
  flex-shrink: 0;
}
</style>

<template>
  <AppDialog :open="visible" :width="640" :title="plugin.title" :closable="canClose" :mask-closable="canClose" :keyboard="canClose" dialog-class="plugin-detail-dialog" drawer @cancel="close" @closed="finishClose">
    <div class="plugin-detail-content stack gap-4">
      <div class="row-between flex-wrap gap-2">
        <span class="synra-pill">{{ messages.plugins.states[plugin.state as keyof typeof messages.plugins.states] ?? plugin.state }}</span>
        <div class="row flex-wrap gap-2">
          <button v-if="canOpenPlugin(plugin)" type="button" data-variant="primary" class="synra-button" :aria-busy="operation === 'open'" :disabled="(busy) || (operation === 'open')" @click="library.open(plugin)">
            {{ messages.plugins.openAction }}
          </button>
          <button v-else-if="plugin.state === 'disabled'" type="button" data-variant="primary" class="synra-button" :aria-busy="operation === 'toggle'" :disabled="(busy) || (operation === 'toggle')" @click="library.toggle(plugin, true)">
            {{ messages.plugins.workflow.enableAction }}
          </button>
          <button v-if="plugin.hasUi" type="button" data-variant="quiet" class="synra-button synra-icon-button" :aria-label="favoriteLabel" :title="favoriteLabel" :aria-pressed="isFavorite" @click="favorites.toggle(plugin.pluginId)">
            <span :class="isFavorite ? 'i-carbon-star-filled' : 'i-carbon-star'" aria-hidden="true" />
          </button>
          <PluginActionMenu :plugin="plugin" :disabled="busy" @action="action" />
        </div>
      </div>
      <ErrorNotice v-if="library.errors[plugin.pluginId]" :code="library.errors[plugin.pluginId]!.code" :detail="library.errors[plugin.pluginId]!.detail" :actions="library.errors[plugin.pluginId]!.actions" />
      <PageTabs v-model:active-key="tab" :items="detailItems" :label="plugin.title" horizontal scroll-panels>
        <template #overview>
          <div v-if="plugin.state !== 'disabled' && plugin.state !== 'awaiting_consent'" class="mb-4 pb-3 border-b border-line row-between gap-3 min-h-11">
            <span class="text-base">{{ messages.plugins.enableLabel(plugin.title) }}</span>
            <PluginEnableSwitch :plugin="plugin" :library="library" />
          </div>
          <PluginOverview :plugin="plugin" />
          <div v-if="plugin.hybrid" class="mt-3 stack gap-2">
            <p class="text-sm text-ink-dim m-0">
              {{ messages.plugins.workflow.peerSetup }}
            </p>
            <button type="button" class="synra-button self-start" :disabled="busy" @click="action('sync')">
              {{ messages.plugins.syncAction }}
            </button>
          </div>
          <button v-if="plugin.state === 'faulted'" type="button" class="synra-button mt-4" :disabled="busy" @click="library.retry(plugin)">
            {{ messages.plugins.retry }}
          </button>
        </template>
        <template #permissions>
          <PluginPermissions :plugin="plugin" />
        </template>
        <template #audit>
          <PluginAudit :plugin-id="plugin.pluginId" :active="tab === 'audit'" :parent-layer="detailLayer" />
        </template>
      </PageTabs>
    </div>
  </AppDialog>
  <PluginSync ref="sync" triggerless :plugin="plugin" :operations="library.operations" :parent-layer="detailLayer" />
  <PluginInstallConsent v-if="consentOpen" :plugin="plugin" :library="library" @close="close" @approved="reviewed" />
  <PluginReload v-if="reloading" :plugin="plugin" :library="library" :parent-layer="detailLayer" @close="reloading = false" />
</template>

<script setup lang="ts">
import type { PluginSnapshot } from '@synra/protocol'
import type { PluginLibrary } from '../../features/plugins/library'
import type { PluginMenuAction } from '../../features/plugins/menu'
import { computed, ref, watch } from 'vue'
import { useAnimatedDialog } from '../../composables/use-animated-dialog'
import { canOpenPlugin } from '../../features/plugins/availability'
import { messages } from '../../messages'
import { useFavoritePluginsStore } from '../../stores/favorite-plugins'
import AppDialog from '../AppDialog.vue'
import ErrorNotice from '../ErrorNotice.vue'
import PageTabs from '../PageTabs.vue'
import PluginActionMenu from './plugin-action-menu.vue'
import PluginAudit from './plugin-audit.vue'
import PluginEnableSwitch from './plugin-enable-switch.vue'
import PluginInstallConsent from './plugin-install-consent.vue'
import PluginOverview from './plugin-overview.vue'
import PluginPermissions from './plugin-permissions.vue'
import PluginReload from './plugin-reload.vue'
import PluginSync from './plugin-sync.vue'

const props = defineProps<{ plugin: PluginSnapshot, library: PluginLibrary, initialTab?: string }>()
const emit = defineEmits<{ close: [], remove: [plugin: PluginSnapshot, parentLayer: symbol] }>()
const detailLayer = Symbol('plugin details')
const favorites = useFavoritePluginsStore()
const isFavorite = computed(() => favorites.ids.includes(props.plugin.pluginId))
const favoriteLabel = computed(() => isFavorite.value
  ? messages.plugins.workflow.unfavorite
  : messages.plugins.workflow.favorite)
const detailItems = computed(() => [
  { key: 'overview', label: messages.plugins.workflow.overview },
  { key: 'permissions', label: messages.plugins.workflow.permissions },
  { key: 'audit', label: messages.plugins.audit.title }
])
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
  canClose: () => canClose.value,
  layer: { id: detailLayer }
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
      emit('remove', props.plugin, detailLayer)
      break
  }
}
</script>
