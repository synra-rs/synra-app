<template>
  <section class="pb-6 stack gap-5 max-w-4xl min-w-0" data-page-width="narrow-workspace">
    <PageHeader :title="messages.plugins.title">
      <button type="button" class="synra-button" :aria-label="messages.plugins.publishers.manage(attentionCount)" aria-haspopup="dialog" data-testid="publishers-toggle" @click="publishersOpen = true">
        {{ messages.plugins.publishers.title }}
        <span v-if="attentionCount" class="synra-pill" data-tone="warning" aria-hidden="true">{{ attentionCount }}</span>
      </button>
      <button ref="installTrigger" type="button" data-variant="primary" class="synra-button" aria-haspopup="dialog" data-testid="install-toggle" @click="installOpen = true">
        <span class="i-carbon-add" aria-hidden="true" />
        {{ messages.plugins.workflow.localInstall }}
      </button>
    </PageHeader>
    <div v-if="library.note" class="synra-feedback stack gap-2" role="status">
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
      <button type="button" class="synra-button self-start" :aria-busy="library.loading" :disabled="library.loading" @click="library.load()">
        {{ messages.actions.retry }}
      </button>
    </div>
    <PageTabs :active-key="category" :label="messages.plugins.title" :items="categoryItems" data-testid="plugin-category" horizontal @change="selectCategory">
      <template #installed>
        <div class="stack gap-3 min-w-0" data-testid="plugin-installed-view">
          <div v-if="store.plugins.length" class="row gap-2 min-w-0">
            <input ref="filterInput" v-model="filter" type="search" class="synra-input max-w-md w-full" :aria-label="messages.plugins.filterPlaceholder" :placeholder="messages.plugins.filterPlaceholder">
          </div>
          <template v-if="!store.plugins.length">
            <p v-if="!library.error && (library.loading || !store.hasSnapshot)" class="text-base text-ink-dim m-0" role="status">
              {{ messages.plugins.workflow.loading }}
            </p>
            <div v-else-if="!library.error" class="synra-empty">
              <span class="i-carbon-application text-2xl text-ink-dim" aria-hidden="true" />
              <p class="m-0">
                {{ messages.plugins.empty }}
              </p>
              <button type="button" class="synra-button" @click="openDiscovery">
                {{ messages.plugins.categories.discover }}
              </button>
            </div>
          </template>
          <div v-else-if="!visiblePlugins.length" class="synra-empty">
            <p class="m-0" role="status">
              {{ messages.plugins.noMatch }}
            </p>
            <button type="button" class="synra-button" @click="clearFilter">
              {{ messages.plugins.clearFilter }}
            </button>
          </div>
          <ul v-else class="synra-list border border-line rounded-surface bg-surface">
            <PluginRow v-for="plugin in visiblePlugins" :key="plugin.pluginId" :plugin="plugin" :library="library" :attention="needsAttention(plugin.publisher)" @details="tab => showDetails(plugin.pluginId, tab)" @action="action => rowAction(plugin, action)" />
          </ul>
        </div>
      </template>
      <template #discover>
        <RegistryDiscover ref="discoverPanel" data-testid="plugin-discover-view" @installed="installed" @details="showDetails" />
      </template>
    </PageTabs>
    <PluginDetail v-if="targetPlugin" :key="targetPlugin.pluginId" :plugin="targetPlugin" :library="library" :initial-tab="detailTab" @close="leaveTarget" @remove="confirmRemoval" />
    <div v-else-if="targetId && store.hasSnapshot && !library.loading && !library.error" class="stack gap-2 items-start" data-testid="plugin-target">
      <p class="text-base m-0">
        {{ messages.plugins.notFound(targetId) }}
      </p><button type="button" class="synra-button" @click="leaveTarget">
        {{ messages.plugins.showAll }}
      </button>
    </div>
    <PluginInstallConsent v-if="consentPlugin" :plugin="consentPlugin" :library="library" @close="consentPluginId = ''" @approved="finishConsent" />
    <PluginRemoval v-if="removing && removingPlugin" :plugin="removingPlugin" :library="library" :parent-layer="removing.parentLayer" @close="closeRemoval" />
    <PluginReload v-if="reloadingPlugin" :plugin="reloadingPlugin" :library="library" @close="reloadingId = ''" />
    <PluginSync v-if="syncPlugin" :key="syncPlugin.pluginId" ref="rowSync" triggerless :plugin="syncPlugin" :operations="library.operations" />
    <LocalInstallDialog v-if="installOpen" @close="installOpen = false" @installed="installed" />
    <PublisherManager v-if="publishersOpen" :model="publishers" @close="publishersOpen = false" />
  </section>
</template>

<script setup lang="ts">
import type { InstallReport, PluginSnapshot } from '@synra/protocol'
import type { PluginMenuAction } from '../features/plugins/menu'
import { computed, defineAsyncComponent, nextTick, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import DetailsButton from '../components/DetailsButton.vue'
import ErrorNotice from '../components/ErrorNotice.vue'
import PageHeader from '../components/PageHeader.vue'
import PageTabs from '../components/PageTabs.vue'
import LocalInstallDialog from '../components/plugins/local-install-dialog.vue'
import PluginInstallConsent from '../components/plugins/plugin-install-consent.vue'
import PluginReload from '../components/plugins/plugin-reload.vue'
import PluginRemoval from '../components/plugins/plugin-removal.vue'
import PluginRow from '../components/plugins/plugin-row.vue'
import PluginSync from '../components/plugins/plugin-sync.vue'
import PublisherManager from '../components/plugins/publisher-manager.vue'
import PublisherPrompt from '../components/plugins/publisher-prompt.vue'
import RegistryDiscover from '../components/plugins/registry-discover.vue'
import { usePluginLibrary } from '../features/plugins/library'
import { usePublishers } from '../features/plugins/publishers'
import { messages } from '../messages'
import { usePluginsStore } from '../stores/plugins'

const PluginDetail = defineAsyncComponent(() => import('../components/plugins/plugin-detail.vue'))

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
const installTrigger = ref<HTMLButtonElement>()
const publishersOpen = ref(false)
const filterInput = ref<HTMLInputElement>()
const categoryItems = computed(() => [
  { key: 'installed', label: messages.plugins.categories.installed },
  { key: 'discover', label: messages.plugins.categories.discover }
])
function clearFilter(): void {
  filter.value = ''
  filterInput.value?.focus()
}
const discoverPanel = ref<InstanceType<typeof RegistryDiscover>>()
const consentPluginId = ref('')
const pendingPublisher = ref<{ id: string, fingerprint: string }>()
const detailTab = ref('overview')
const removing = ref<{ plugin: PluginSnapshot, parentLayer: symbol | undefined }>()
const reloadingId = ref('')
const syncId = ref('')
const rowSync = ref<InstanceType<typeof PluginSync>>()
const removingPlugin = computed(() => removing.value && (store.plugin(removing.value.plugin.pluginId) ?? removing.value.plugin))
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
  if (targetId.value === id && removing.value?.plugin.pluginId !== id)
    void leaveTarget()
}
function confirmRemoval(plugin: PluginSnapshot, parentLayer?: symbol): void {
  removing.value = { plugin, parentLayer }
}
function closeRemoval(): void {
  const id = removing.value?.plugin.pluginId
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
  detailTrigger = undefined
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
    confirmRemoval(plugin)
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
  detailTrigger = installTrigger.value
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
