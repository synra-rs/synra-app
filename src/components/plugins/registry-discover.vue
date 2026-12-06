<template>
  <section class="stack gap-4 min-w-0" :aria-label="messages.plugins.catalog.title">
    <div class="stack gap-2 sm:flex-row sm:items-center">
      <form class="row flex-1 gap-2 min-w-0" role="search" @submit.prevent="submit">
        <input ref="searchField" v-model="text" type="search" class="synra-input flex-1 min-w-0" :aria-label="messages.plugins.catalog.placeholder" :placeholder="messages.plugins.catalog.placeholder" @keydown.enter="submitFromKeyboard">
        <button type="submit" data-variant="primary" class="synra-button" :aria-busy="searching" :disabled="!text.trim() || busy || registryMissing">
          {{ messages.plugins.catalog.action }}
        </button>
      </form>
      <select v-if="results.length" v-model="sort" :aria-label="messages.plugins.catalog.sort" class="synra-input max-w-full self-end" :disabled="busy">
        <option v-for="option in sortOptions" :key="option.value" :value="option.value">
          {{ option.label }}
        </option>
      </select>
    </div>
    <div v-if="registryMissing" class="synra-feedback stack gap-2 items-start">
      <p class="text-base text-ink-dim m-0">
        {{ messages.plugins.workflow.registryMissing }}
      </p>
      <button type="button" class="synra-button" @click="openRegistrySettings">
        {{ messages.actions.openSettings }}
      </button>
    </div>
    <div v-else-if="error" class="stack gap-2">
      <p v-if="state === 'searchUnsupported'" class="text-base text-ink-dim m-0">
        {{ messages.plugins.workflow.registrySearchUnsupported }}
      </p>
      <button v-if="state === 'searchUnsupported'" type="button" class="synra-button self-start" @click="selected = text.trim()">
        {{ messages.plugins.workflow.previewPluginId }}
      </button>
      <ErrorNotice :code="error.code" :detail="error.detail" :actions="error.actions" @retry="retry" />
    </div>
    <p v-if="searching" class="text-base text-ink-dim m-0" role="status">
      {{ messages.plugins.workflow.loading }}
    </p>
    <ul v-if="results.length" class="synra-list m-0 p-0 list-none">
      <li v-for="item in results" :key="item.pluginId" class="synra-row row-between flex-wrap gap-3 min-w-0">
        <div class="stack gap-1 min-w-0">
          <span class="text-base font-semibold break-words">{{ item.title }}</span>
          <span v-if="item.description" class="text-sm text-ink-dim break-words">{{ item.description }}</span>
          <span class="text-sm text-ink-dim break-words">{{ item.publisher }} · {{ item.version }}</span>
          <span class="text-sm text-ink-dim truncate" :title="item.pluginId">{{ item.pluginId }}</span>
        </div>
        <button type="button" class="synra-button shrink-0" @click="show(item.pluginId, item.installed)">
          {{ store.plugin(item.pluginId) || item.installed ? messages.plugins.categories.installed : messages.plugins.workflow.details }}
        </button>
      </li>
    </ul>
    <div v-if="searched && !results.length && !error && !busy" class="synra-empty" role="status">
      <span class="i-carbon-search text-2xl text-ink-dim" aria-hidden="true" />
      <p class="m-0">
        {{ messages.plugins.catalog.empty }}
      </p>
    </div>
    <p v-else-if="!searched && !busy && !error && !registryMissing" class="text-base text-ink-dim m-0">
      {{ messages.plugins.catalog.idle }}
    </p>
    <button v-if="hasMore" type="button" class="synra-button self-start" :aria-busy="loadingMore" :disabled="(busy) || (loadingMore)" @click="loadMore">
      {{ messages.plugins.catalog.loadMore }}
    </button>
    <RegistryInstallDialog v-if="selected" :key="selected" :plugin-id="selected" @close="selected = ''" @installed="installed" />
  </section>
</template>

<script setup lang="ts">
import type { InstallReport } from '@synra/protocol'
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { kernel } from '../../app/kernel'
import ErrorNotice from '../../components/ErrorNotice.vue'
import { useCatalog } from '../../features/plugins/catalog'
import { messages } from '../../messages'
import { usePluginsStore } from '../../stores/plugins'
import { useSettingsStore } from '../../stores/settings'
import { isComposing } from '../../utils/keyboard'
import RegistryInstallDialog from './registry-install-dialog.vue'

const emit = defineEmits<{ installed: [report: InstallReport], details: [id: string] }>()
const route = useRoute()
const router = useRouter()
const store = usePluginsStore()
const settings = useSettingsStore()
const searchField = ref<HTMLInputElement>()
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
function submitFromKeyboard(event: KeyboardEvent): void {
  if (isComposing(event))
    return
  event.preventDefault()
  submit()
}
function submit(): void {
  if (!registryMissing.value && !busy.value && text.value.trim())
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
