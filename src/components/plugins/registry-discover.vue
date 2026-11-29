<template>
  <section class="stack gap-4 min-w-0" :aria-label="messages.plugins.catalog.title">
    <div class="stack gap-2 sm:flex-row sm:items-center">
      <div class="row flex-1 gap-2 min-w-0">
        <AInput ref="searchField" v-model:value="text" class="flex-1 min-w-0" :aria-label="messages.plugins.catalog.placeholder" :placeholder="messages.plugins.catalog.placeholder" allow-clear @press-enter="submit">
          <template #prefix>
            <span class="i-carbon-search text-ink-dim" aria-hidden="true" />
          </template>
        </AInput>
        <AButton type="primary" :loading="searching" :disabled="!text.trim() || busy || registryMissing" @click="search">
          {{ messages.plugins.catalog.action }}
        </AButton>
      </div>
      <ASelect v-if="results.length" v-model:value="sort" :options="sortOptions" :aria-label="messages.plugins.catalog.sort" class="w-36 self-end" :disabled="busy" />
    </div>
    <div v-if="registryMissing" class="stack gap-2 items-start">
      <p class="text-base text-ink-dim m-0">
        {{ messages.plugins.workflow.registryMissing }}
      </p>
      <AButton @click="openRegistrySettings">
        {{ messages.actions.openSettings }}
      </AButton>
    </div>
    <div v-else-if="error" class="stack gap-2">
      <p v-if="state === 'searchUnsupported'" class="text-base text-ink-dim m-0">
        {{ messages.plugins.workflow.registrySearchUnsupported }}
      </p>
      <AButton v-if="state === 'searchUnsupported'" class="self-start" @click="selected = text.trim()">
        {{ messages.plugins.workflow.previewPluginId }}
      </AButton>
      <ErrorNotice :code="error.code" :detail="error.detail" :actions="error.actions" @retry="retry" />
    </div>
    <p v-if="searching" class="text-base text-ink-dim m-0" role="status">
      {{ messages.plugins.workflow.loading }}
    </p>
    <div v-if="results.length" class="border border-line rounded-surface bg-surface divide-line divide-y">
      <article v-for="item in results" :key="item.pluginId" class="px-3 py-3 row-between gap-3 min-w-0 sm:px-4">
        <div class="stack gap-1 min-w-0">
          <span class="text-base font-medium truncate" :title="item.title">{{ item.title }}</span>
          <span v-if="item.description" class="text-sm text-ink-dim break-words">{{ item.description }}</span>
          <span class="text-sm text-ink-dim break-words">{{ item.publisher }} · {{ item.version }}</span>
          <span class="text-sm text-ink-dim truncate" :title="item.pluginId">{{ item.pluginId }}</span>
        </div>
        <AButton size="small" class="touch-row-action shrink-0" @click="show(item.pluginId, item.installed)">
          {{ store.plugin(item.pluginId) || item.installed ? messages.plugins.categories.installed : messages.plugins.workflow.details }}
        </AButton>
      </article>
    </div>
    <p v-if="searched && !results.length && !error && !busy" class="text-base text-ink-dim m-0">
      {{ messages.plugins.catalog.empty }}
    </p>
    <p v-else-if="!searched && !busy && !error && !registryMissing" class="text-base text-ink-dim m-0">
      {{ messages.plugins.catalog.idle }}
    </p>
    <AButton v-if="hasMore" class="self-start" :loading="loadingMore" :disabled="busy" @click="loadMore">
      {{ messages.plugins.catalog.loadMore }}
    </AButton>
    <RegistryInstallDialog v-if="selected" :key="selected" :plugin-id="selected" @close="selected = ''" @installed="installed" />
  </section>
</template>

<script setup lang="ts">
import type { InstallReport } from '@synra/protocol'
import { Button as AButton, Input as AInput, Select as ASelect } from 'ant-design-vue'
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { kernel } from '../../app/kernel'
import ErrorNotice from '../../components/ErrorNotice.vue'
import { useCatalog } from '../../features/plugins/catalog'
import { messages } from '../../messages'
import { usePluginsStore } from '../../stores/plugins'
import { useSettingsStore } from '../../stores/settings'
import RegistryInstallDialog from './registry-install-dialog.vue'

const emit = defineEmits<{ installed: [report: InstallReport], details: [id: string] }>()
const route = useRoute()
const router = useRouter()
const store = usePluginsStore()
const settings = useSettingsStore()
const searchField = ref<{ focus: () => void }>()
defineExpose({
  focusSearch: () => searchField.value?.focus()
})
const registry = computed(() => settings.value('plugins.registry'))
const { text, sort, results, searched, error, state, hasMore, searching, loadingMore, busy, search, loadMore, retry } = useCatalog(kernel, () => JSON.stringify(registry.value))
const registryMissing = computed(() => {
  const value = registry.value
  return state.value === 'notConfigured' || (settings.ready && (
    value === undefined || (typeof value === 'string' && !value.trim()) || (Array.isArray(value) && value.length === 0)
  ))
})
watch(() => route.query.q, (value) => {
  if (typeof value === 'string')
    text.value = value
}, { immediate: true })
const selected = ref('')
const sortOptions = computed(() => [
  { label: messages.plugins.catalog.byRelevance, value: 'relevance' },
  { label: messages.plugins.catalog.byName, value: 'name' }
])
function submit(event: KeyboardEvent): void {
  if (!registryMissing.value && !event.isComposing && event.keyCode !== 229)
    void search()
}
function openRegistrySettings(): void {
  void router.push({
    path: '/settings',
    query: { category: 'plugins', from: 'discover', q: text.value || undefined }
  })
}
function show(id: string, installed: boolean): void {
  if (store.plugin(id) || installed)
    emit('details', id)
  else
    selected.value = id
}
function installed(report: InstallReport): void {
  selected.value = ''
  emit('installed', report)
}
</script>
