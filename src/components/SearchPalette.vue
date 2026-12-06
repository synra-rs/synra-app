<style scoped>
.search-palette-layout {
  display: flex;
  height: 100%;
  min-height: 0;
  flex-direction: column;
  gap: 0.75rem;
}

.search-palette-toolbar,
.search-palette-field {
  display: flex;
  align-items: center;
  gap: 0.55rem;
  min-width: 0;
}

.search-palette-toolbar {
  flex-wrap: wrap;
}

.search-palette-toolbar > button {
  margin-inline-start: auto;
}

.search-palette-field {
  flex: 1 0 min(100%, 11rem);
  padding-inline: clamp(0.5rem, 2vw, 0.65rem);
  border: 1px solid var(--synra-line);
  border-radius: var(--synra-radius-control);
  background: var(--synra-raised);
}

.search-palette-field:focus-within {
  border-color: var(--synra-primary-ink);
  box-shadow: 0 0 0 1px var(--synra-primary-ink);
}

.search-palette-field input {
  flex: 1;
  width: 0;
  min-height: 2.75rem;
  padding-block: 0.45rem;
  border: 0;
  background: transparent;
  font: inherit;
  color: var(--synra-ink);
}

.search-palette-field input:focus-visible {
  outline: none;
}

.search-palette-field input::placeholder {
  color: var(--synra-ink-dim);
}

.search-palette-clear {
  flex: none;
  inline-size: max(2rem, 44px);
  padding-inline: 0;
}

.search-palette-results {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  overscroll-behavior: contain;
}

.search-palette-group,
.search-palette-state {
  padding: 0.5rem;
  color: var(--synra-ink-dim);
  font-size: 0.875rem;
}

.search-palette-group {
  font-weight: 650;
}

.search-palette-option {
  display: flex;
  align-items: center;
  gap: 0.65rem;
  width: 100%;
  min-height: 2.5rem;
  padding: 0.45rem 0.6rem;
  border: 0;
  border-radius: var(--synra-radius-control);
  background: transparent;
  color: var(--synra-ink);
  text-align: start;
  cursor: pointer;
}

.search-palette-option[aria-selected='true'] {
  box-shadow: inset 0.18rem 0 var(--synra-primary-ink);
  background: var(--synra-selection);
}

.search-palette-detail {
  flex: 0 1 42%;
  color: var(--synra-ink-dim);
  font-size: 0.8125rem;
  text-align: end;
  overflow-wrap: anywhere;
}

@media (any-pointer: coarse) {
  .search-palette-option {
    min-height: 2.75rem;
  }
}

@media (forced-colors: active) {
  .search-palette-field:focus-within {
    outline: 2px solid Highlight;
  }

  .search-palette-option[aria-selected='true'] {
    border-inline-start: 0.2rem solid Highlight;
  }
}
</style>

<template>
  <AppDialog
    :open="visible"
    :title="messages.search.title"
    :show-title="false"
    :closable="false"
    :width="620"
    :height="470"
    :centered="false"
    :drawer-autofocus="false"
    unmount-content
    dialog-class="search-palette"
    @cancel="close"
    @closed="finishClose"
    @drawer-opened="focusSearch"
  >
    <div class="search-palette-layout">
      <div class="search-palette-toolbar">
        <div class="search-palette-field">
          <span :class="icons.search" class="text-ink-dim shrink-0" aria-hidden="true" />
          <input
            :ref="setField"
            v-model="query"
            type="text"
            :placeholder="messages.search.placeholder"
            :aria-label="messages.search.placeholder"
            autocomplete="off"
            spellcheck="false"
            role="combobox"
            aria-autocomplete="list"
            aria-controls="search-results"
            :aria-expanded="results.length > 0"
            :aria-activedescendant="activeId ? optionDomId(activeId) : undefined"
            @keydown="onKeydown"
          >
          <button v-if="query" type="button" class="synra-button search-palette-clear" data-variant="quiet" :aria-label="messages.search.clear" @mousedown.prevent @click="clearQuery">
            <span class="i-carbon-close" aria-hidden="true" />
          </button>
        </div>
        <button type="button" class="synra-button shrink-0" data-variant="quiet" :aria-label="messages.search.close" @click="close">
          {{ messages.search.closeAction }}
        </button>
      </div>
      <div ref="resultPane" class="search-palette-results">
        <p v-if="!query.trim()" class="search-palette-state m-0">
          {{ messages.search.scope }}
        </p>
        <div v-show="results.length > 0" id="search-results" role="listbox" :aria-label="messages.search.title">
          <div v-for="group in grouped" :key="group.id" role="group" :aria-labelledby="`search-group-${group.id}`">
            <div :id="`search-group-${group.id}`" class="search-palette-group">
              {{ group.label }}
            </div>
            <button
              v-for="item in group.items"
              :id="optionDomId(item.id)"
              :key="item.id"
              type="button"
              role="option"
              :aria-selected="item.id === activeId"
              tabindex="-1"
              class="search-palette-option"
              @click="choose(item)"
              @mouseenter="activeId = item.id"
            >
              <span :class="item.icon" class="text-ink-dim shrink-0" aria-hidden="true" />
              <span class="flex-1 min-w-0 break-words">{{ item.label }}</span>
              <span v-if="item.detail" class="search-palette-detail">{{ item.detail }}</span>
            </button>
          </div>
        </div>
        <div v-if="query.trim() && pluginStatus === 'loading'" class="search-palette-state" role="status">
          {{ messages.search.loadingPlugins }}
        </div>
        <div v-else-if="query.trim() && pluginStatus === 'failed'" class="search-palette-state synra-actions">
          <span role="status">{{ messages.search.pluginsUnavailable }}</span>
          <button type="button" class="synra-button" @click="loadPlugins">
            {{ messages.plugins.retry }}
          </button>
        </div>
        <div v-else-if="!results.length" class="search-palette-state" role="status">
          {{ messages.search.empty }}
        </div>
      </div>
    </div>
  </AppDialog>
</template>

<script setup lang="ts">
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
