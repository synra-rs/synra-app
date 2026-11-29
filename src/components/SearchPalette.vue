<style>
.search-palette .ant-drawer-body > div,
.search-palette-layout {
  height: 100%;
}

.search-palette-field {
  min-height: calc(var(--synra-control-standard) + 2px);
}

.search-palette-close.ant-btn {
  min-height: var(--synra-control-touch);
}

.search-palette-results {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-height: 0;
  overflow-y: auto;
  overscroll-behavior: contain;
  scrollbar-gutter: stable;
}
</style>

<template>
  <AppDialog
    v-slot="{ isDrawer }"
    :open="visible"
    :title="messages.search.title"
    :show-title="false"
    :closable="false"
    :width="560"
    :height="480"
    :centered="false"
    :drawer-autofocus="false"
    dialog-class="search-palette"
    @cancel="close"
    @closed="finishClose"
    @drawer-opened="focusSearch"
  >
    <div class="search-palette-layout stack gap-3">
      <div class="row shrink-0 gap-2">
        <div class="search-palette-field px-3 border border-line rounded-control bg-raised row flex-1 gap-2 min-w-0 items-center">
          <span :class="icons.search" class="text-ink-dim shrink-0" aria-hidden="true" />
          <AInput
            :ref="setField"
            v-model:value="query"
            type="text"
            class="flex-1 min-w-0" :bordered="false"
            :placeholder="messages.search.placeholder"
            :aria-label="messages.search.placeholder"
            role="combobox"
            aria-controls="search-results"
            :aria-expanded="results.length > 0"
            :aria-activedescendant="activeId ? optionDomId(activeId) : undefined"
            @keydown="onKeydown"
          />
          <AButton v-if="query" type="text" class="synra-icon-button" :aria-label="messages.search.clear" @mousedown.prevent @click="clearQuery">
            <span class="i-carbon-close" aria-hidden="true" />
          </AButton>
        </div>
        <AButton v-if="isDrawer" type="text" class="search-palette-close shrink-0" :aria-label="messages.search.close" @click="close">
          {{ messages.search.closeAction }}
        </AButton>
      </div>
      <div ref="resultPane" class="search-palette-results">
        <p v-if="!query.trim()" class="text-sm text-ink-dim m-0 mb-2">
          {{ messages.search.scope }}
        </p>
        <div v-show="results.length > 0" id="search-results" role="listbox" :aria-label="messages.search.title">
          <template v-for="group in grouped" :key="group.id">
            <div class="text-sm text-ink-dim mb-1 mt-1">
              {{ group.label }}
            </div>
            <button
              v-for="item in group.items"
              :id="optionDomId(item.id)"
              :key="item.id"
              type="button"
              role="option"
              :aria-selected="item.id === activeId"
              class="synra-choice text-base px-2 text-start border-0 rounded-control bg-transparent row gap-2 min-h-8 w-full items-center hover:bg-surface"
              :class="{ 'bg-raised': item.id === activeId }"
              @click="choose(item)"
              @mouseenter="activeId = item.id"
            >
              <span :class="item.icon" class="text-ink-dim shrink-0" aria-hidden="true" />
              <span class="flex-1 min-w-0 truncate">{{ item.label }}</span>
              <span v-if="item.detail" class="text-sm text-ink-dim shrink-0">{{ item.detail }}</span>
            </button>
          </template>
        </div>
        <div v-if="query.trim() && pluginStatus === 'loading'" class="text-sm text-ink-dim py-2" role="status">
          {{ messages.search.loadingPlugins }}
        </div>
        <div v-else-if="query.trim() && pluginStatus === 'failed'" class="text-sm text-ink-dim py-2 row gap-2">
          <span role="status">{{ messages.search.pluginsUnavailable }}</span>
          <AButton size="small" @click="loadPlugins">
            {{ messages.plugins.retry }}
          </AButton>
        </div>
        <div v-else-if="!results.length" class="text-ink-dim py-4 text-center stack flex-1 gap-2 min-h-fit items-center justify-center" role="status">
          <span :class="icons.search" class="text-2xl" aria-hidden="true" />
          <span>{{ messages.search.empty }}</span>
        </div>
      </div>
    </div>
  </AppDialog>
</template>

<script setup lang="ts">
import { Button as AButton, Input as AInput } from 'ant-design-vue'
import { ref, watch } from 'vue'
import { icons } from '../app/icon-map'
import { messages } from '../messages'
import AppDialog from './AppDialog.vue'
import { useSearchPalette } from './search/use-search-palette'

const { visible, query, setField, clearQuery, loadPlugins, pluginStatus, activeId, results, grouped, optionDomId, show, close, choose, onKeydown, focusSearch, finishClose } = useSearchPalette()
const resultPane = ref<HTMLElement>()
watch(query, () => {
  if (resultPane.value)
    resultPane.value.scrollTop = 0
}, { flush: 'post' })
defineExpose({
  show,
  close,
  isVisible: () => visible.value
})
</script>
