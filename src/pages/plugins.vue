<style scoped>
.plugin-header-more {
  position: relative;
}

.plugin-header-more-dot {
  position: absolute;
  top: 0.35rem;
  right: 0.35rem;
  width: 0.5rem;
  height: 0.5rem;
  background: var(--synra-warning, #d97706);
  border: 2px solid var(--synra-screen, #fff);
  border-radius: 9999px;
}
</style>

<template>
  <section class="pb-4 stack gap-4 max-w-4xl min-w-0" data-page-width="narrow-workspace">
    <PageHeader :title="messages.plugins.title">
      <ADropdown :trigger="['click']">
        <AButton type="text" class="plugin-header-more synra-icon-button touch-row-action" :aria-label="messages.plugins.workflow.more" data-testid="plugins-more">
          <template #icon>
            <span class="i-carbon-overflow-menu-horizontal" aria-hidden="true" />
            <span v-if="attentionCount" class="plugin-header-more-dot" aria-hidden="true" />
          </template>
        </AButton>
        <template #overlay>
          <AMenu @click="({ key }) => key === 'publishers' && (publishersOpen = true)">
            <AMenu.Item key="publishers" data-testid="publishers-toggle">
              {{ messages.plugins.publishers.manage(attentionCount) }}
            </AMenu.Item>
          </AMenu>
        </template>
      </ADropdown>
      <AButton type="primary" size="small" class="touch-row-action" data-testid="install-toggle" @click="installOpen = true">
        {{ messages.plugins.workflow.localInstall }}
      </AButton>
    </PageHeader>
    <div v-if="library.note" class="pb-3 border-b border-line stack gap-2" role="status">
      <p class="text-base m-0">
        {{ library.note }}
      </p>
      <p v-for="warning in library.warnings" :key="warning" class="text-sm text-warn m-0">
        {{ warning }}
      </p>
    </div>
    <PublisherPrompt v-if="pendingPublisher" :publisher="pendingPublisher" :busy="!!publishers.deciding" :error="publishers.errors[pendingPublisher.id]" @decide="decidePending" @dismiss="pendingPublisher = undefined" />
    <DetailsButton v-if="library.leftovers.length" :title="messages.plugins.leftBehind(library.leftovers.length)">
      <ul class="m-0 ps-5">
        <li v-for="path in library.leftovers" :key="path" class="font-mono break-all">
          {{ path }}
        </li>
      </ul>
    </DetailsButton>
    <div v-if="library.error && (category === 'installed' || targetId)" class="stack gap-2">
      <ErrorNotice :code="library.error.code" :detail="library.error.detail" :actions="library.error.actions?.filter(action => action.kind !== 'retry')" />
      <AButton class="touch-row-action self-start" :loading="library.loading" :disabled="library.loading" @click="library.load()">
        {{ messages.actions.retry }}
      </AButton>
    </div>
    <PageTabs :active-key="category" :aria-label="messages.plugins.title" data-testid="plugin-category" horizontal @change="selectCategory">
      <ATabPane key="installed" :tab="messages.plugins.categories.installed" force-render>
        <div class="stack gap-3 min-w-0" data-testid="plugin-installed-view">
          <AInput v-if="store.plugins.length" ref="filterInput" v-model:value="filter" class="sm:max-w-md" :aria-label="messages.plugins.filterPlaceholder" :placeholder="messages.plugins.filterPlaceholder" allow-clear>
            <template #prefix>
              <span class="i-carbon-search text-ink-dim" aria-hidden="true" />
            </template>
          </AInput>
          <template v-if="!store.plugins.length">
            <p v-if="!library.error && (library.loading || !store.hasSnapshot)" class="text-base text-ink-dim m-0" role="status">
              {{ messages.plugins.workflow.loading }}
            </p>
            <AEmpty v-else-if="!library.error" :description="messages.plugins.empty">
              <AButton class="touch-row-action" @click="openDiscovery">
                {{ messages.plugins.categories.discover }}
              </AButton>
            </AEmpty>
          </template>
          <AEmpty v-else-if="!visiblePlugins.length" :description="messages.plugins.noMatch">
            <AButton @click="filter = ''">
              {{ messages.plugins.clearFilter }}
            </AButton>
          </AEmpty>
          <div v-else class="border border-line rounded-surface bg-surface divide-line divide-y">
            <PluginRow v-for="plugin in visiblePlugins" :key="plugin.pluginId" :plugin="plugin" :library="library" :attention="needsAttention(plugin.publisher)" @details="tab => showDetails(plugin.pluginId, tab)" @action="action => rowAction(plugin, action)" />
          </div>
        </div>
      </ATabPane>
      <ATabPane key="discover" :tab="messages.plugins.categories.discover" force-render>
        <RegistryDiscover ref="discoverPanel" data-testid="plugin-discover-view" @installed="installed" @details="showDetails" />
      </ATabPane>
    </PageTabs>
    <PluginDetail v-if="targetPlugin" :key="targetPlugin.pluginId" :plugin="targetPlugin" :library="library" :initial-tab="detailTab" @close="leaveTarget" @remove="removing = $event" />
    <div v-else-if="targetId && store.hasSnapshot && !library.loading && !library.error" class="stack gap-2 items-start" data-testid="plugin-target">
      <p class="text-base m-0">
        {{ messages.plugins.notFound(targetId) }}
      </p><AButton @click="leaveTarget">
        {{ messages.plugins.showAll }}
      </AButton>
    </div>
    <PluginInstallConsent v-if="consentPlugin" :plugin="consentPlugin" :library="library" @close="consentPluginId = ''" @approved="finishConsent" />
    <PluginRemoval v-if="removingPlugin" :plugin="removingPlugin" :library="library" @close="closeRemoval" />
    <PluginReload v-if="reloadingPlugin" :plugin="reloadingPlugin" :library="library" @close="reloadingId = ''" />
    <PluginSync v-if="syncPlugin" :key="syncPlugin.pluginId" ref="rowSync" triggerless :plugin="syncPlugin" :operations="library.operations" />
    <LocalInstallDialog v-if="installOpen" @close="installOpen = false" @installed="installed" />
    <PublisherManager v-if="publishersOpen" :model="publishers" @close="publishersOpen = false" />
  </section>
</template>

<script setup lang="ts">
import type { InstallReport, PluginSnapshot } from '@synra/protocol'
import type { PluginMenuAction } from '../features/plugins/menu'
import { Button as AButton, Dropdown as ADropdown, Empty as AEmpty, Input as AInput, Menu as AMenu, TabPane as ATabPane } from 'ant-design-vue'
import { computed, defineAsyncComponent, nextTick, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import DetailsButton from '../components/DetailsButton.vue'
import ErrorNotice from '../components/ErrorNotice.vue'
import PageHeader from '../components/PageHeader.vue'
import PageTabs from '../components/PageTabs.vue'
import PluginInstallConsent from '../components/plugins/plugin-install-consent.vue'
import PluginReload from '../components/plugins/plugin-reload.vue'
import PluginRemoval from '../components/plugins/plugin-removal.vue'
import PluginRow from '../components/plugins/plugin-row.vue'
import PluginSync from '../components/plugins/plugin-sync.vue'
import PublisherPrompt from '../components/plugins/publisher-prompt.vue'
import RegistryDiscover from '../components/plugins/registry-discover.vue'
import { usePluginLibrary } from '../features/plugins/library'
import { usePublishers } from '../features/plugins/publishers'
import { messages } from '../messages'
import { usePluginsStore } from '../stores/plugins'

const PluginDetail = defineAsyncComponent(() => import('../components/plugins/plugin-detail.vue'))
const LocalInstallDialog = defineAsyncComponent(() => import('../components/plugins/local-install-dialog.vue'))
const PublisherManager = defineAsyncComponent(() => import('../components/plugins/publisher-manager.vue'))

const store = usePluginsStore()
const library = usePluginLibrary(onRemoved)
const publishers = usePublishers()
const route = useRoute()
const router = useRouter()
const category = computed(() => route.query.category === 'discover'
  ? 'discover'
  : 'installed')
const filter = ref('')
const installOpen = ref(false)
const publishersOpen = ref(false)
const filterInput = ref<{ focus: () => void }>()
const discoverPanel = ref<InstanceType<typeof RegistryDiscover>>()
const consentPluginId = ref('')
const pendingPublisher = ref<{ id: string, fingerprint: string }>()
const detailTab = ref('overview')
const removing = ref<PluginSnapshot>()
const reloadingId = ref('')
const syncId = ref('')
const rowSync = ref<InstanceType<typeof PluginSync>>()
const removingPlugin = computed(() => removing.value && (store.plugin(removing.value.pluginId) ?? removing.value))
const reloadingPlugin = computed(() => store.plugin(reloadingId.value))
const syncPlugin = computed(() => store.plugin(syncId.value))
let detailTrigger: HTMLElement | undefined
const targetId = computed(() => typeof route.query.plugin === 'string'
  ? route.query.plugin
  : '')
const targetPlugin = computed(() => store.plugin(targetId.value))
const consentPlugin = computed<PluginSnapshot | undefined>((previous) => {
  const id = consentPluginId.value
  return store.plugin(id) ?? (previous?.pluginId === id
    ? previous
    : undefined)
})
const visiblePlugins = computed(() => {
  const query = filter.value.trim().toLowerCase()
  return store.plugins.filter(plugin => [plugin.title, plugin.pluginId, plugin.description ?? ''].some(text => text.toLowerCase().includes(query)))
})
const attentionCount = computed(() => publishers.list.filter(publisher => publisher.trust !== 'trusted').length)
function needsAttention(id: string): boolean {
  return publishers.list.some(publisher => publisher.publisherId === id && publisher.trust !== 'trusted')
}
function onRemoved(id: string): void {
  if (targetId.value === id && removing.value?.pluginId !== id)
    void leaveTarget()
}
function closeRemoval(): void {
  const id = removing.value?.pluginId
  removing.value = undefined
  if (id === targetId.value && !store.plugin(id))
    void leaveTarget()
}
onMounted(() => Promise.all([
  library.load(),
  publishers.read()
]))

function selectCategory(value: string | number) {
  const query = { ...route.query }
  if (value === 'discover') {
    query.category = 'discover'
  }
  else {
    delete query.category
    delete query.q
  }
  return router.replace({ path: route.path, query, hash: route.hash })
}

async function openDiscovery(): Promise<void> {
  await selectCategory('discover')
  await nextTick()
  discoverPanel.value?.focusSearch()
}

function showDetails(id: string, tab = 'overview'): void {
  detailTrigger = document.activeElement instanceof HTMLElement
    ? document.activeElement
    : undefined
  detailTab.value = tab
  void router.replace({
    path: route.path,
    query: { ...route.query, plugin: id },
    hash: route.hash
  })
}
async function leaveTarget(): Promise<void> {
  const { plugin: _plugin, ...query } = route.query
  await router.replace({ path: route.path, query, hash: route.hash })
  await nextTick()
  if (detailTrigger?.isConnected)
    detailTrigger.focus()
  else
    filterInput.value?.focus()
}
async function showSync(id: string): Promise<void> {
  syncId.value = id
  await nextTick()
  if (syncId.value === id)
    await rowSync.value?.show()
}
function rowAction(plugin: PluginSnapshot, action: PluginMenuAction): void {
  if (action === 'check')
    void library.checkUpdate(plugin)
  else if (action === 'update')
    void library.update(plugin)
  else if (action === 'remove')
    removing.value = plugin
  else if (action === 'reload')
    reloadingId.value = plugin.pluginId
  else if (action === 'sync')
    void showSync(plugin.pluginId)
  else
    showDetails(plugin.pluginId, action)
}
async function installed(report: InstallReport): Promise<void> {
  installOpen.value = false
  library.note = messages.plugins.workflow.installedHelp
  library.warnings = report.warnings ?? []
  await Promise.all([
    library.load(true),
    publishers.read()
  ])
  consentPluginId.value = report.pluginId
  const known = publishers.list.find(publisher => publisher.publisherId === report.publisherId)
  if (report.publisherId && report.fingerprint && known?.trust !== 'trusted')
    pendingPublisher.value = { id: report.publisherId, fingerprint: report.fingerprint }
}
function finishConsent(id: string): void {
  consentPluginId.value = ''
  library.note = messages.plugins.workflow.approvedHelp
  filter.value = ''
  detailTab.value = 'overview'
  const { category: _category, q: _search, ...query } = route.query
  void router.replace({
    path: route.path,
    query: { ...query, plugin: id },
    hash: route.hash
  })
}
async function decidePending(trust: 'trusted' | 'revoked'): Promise<void> {
  const pending = pendingPublisher.value
  if (pending && await publishers.decide(pending.id, pending.fingerprint, trust) && pendingPublisher.value === pending)
    pendingPublisher.value = undefined
}
</script>
