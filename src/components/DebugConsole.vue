<template>
  <Teleport to="body">
    <button
      v-show="!open && enabled"
      ref="bubble"
      type="button"
      class="debug-bubble border-0 bg-transparent"
      :aria-label="words.open"
      :title="words.open"
      @click="toggle"
    >
      <svg viewBox="0 0 24 24" class="debug-bubble-icon" aria-hidden="true">
        <path
          d="M4 6.5 9 11l-5 4.5M12 18h8"
          fill="none"
          stroke="currentColor"
          stroke-width="1.8"
          stroke-linecap="round"
          stroke-linejoin="round"
        />
      </svg>
      <span v-if="unread > 0" class="debug-bubble-badge">{{ unread > 99 ? '99+' : unread }}</span>
    </button>
    <div
      class="debug-layer"
      :class="{ 'debug-layer-open': visible }"
      :aria-hidden="!visible"
      :inert="!visible"
    >
      <div class="debug-scrim" @click="hide" />
      <section
        class="debug-sheet"
        :class="{ 'debug-sheet-dragging': dragging }"
        :style="{ '--app-sheet-offset': `${offset}px` }"
        role="dialog"
        aria-modal="true"
        :aria-label="words.title"
      >
        <BottomSheetHandle :drag="drag" />
        <header class="debug-head">
          <h2 class="text-sm font-semibold m-0">
            {{ words.title }}
          </h2>
          <button type="button" class="debug-action border-0 bg-transparent" :aria-label="messages.window.close" @click="hide">
            <span class="i-carbon-close" aria-hidden="true" />
          </button>
        </header>
        <div class="debug-filters" role="toolbar" :aria-label="words.tools">
          <button
            type="button"
            class="debug-filter border-0 bg-transparent"
            :class="{ 'debug-filter-on': filter === 'all' }"
            :aria-pressed="filter === 'all'"
            @click="filter = 'all'"
          >
            {{ words.all }}
          </button>
          <button
            type="button"
            class="debug-filter debug-filter-sent border-0 bg-transparent"
            :class="{ 'debug-filter-on': filter === 'sent' }"
            :aria-pressed="filter === 'sent'"
            @click="filter = 'sent'"
          >
            {{ words.sent }}
          </button>
          <button
            type="button"
            class="debug-filter debug-filter-received border-0 bg-transparent"
            :class="{ 'debug-filter-on': filter === 'received' }"
            :aria-pressed="filter === 'received'"
            @click="filter = 'received'"
          >
            {{ words.received }}
          </button>
          <select v-model="peerFilter" class="debug-peer-filter" data-testid="debug-peer-filter" :aria-label="words.peer">
            <option v-for="option in peerOptions" :key="option.value" :value="option.value">
              {{ option.label }}
            </option>
          </select>
          <button ref="searchButton" type="button" class="debug-filter border-0 bg-transparent" :aria-label="words.search" @click="openSearch">
            {{ words.search }}
          </button>
          <div v-if="searchOpen" class="debug-search" role="search">
            <input
              ref="searchField"
              v-model="searchQuery"
              type="search"
              class="debug-search-input"
              :placeholder="words.searchPlaceholder"
              :aria-label="words.searchPlaceholder"
              autocomplete="off"
              spellcheck="false"
              @keydown="onSearchKeydown"
            >
            <button type="button" class="debug-search-button border-0 bg-transparent" :aria-label="words.searchPrevious" @click="searchPrevious">
              ↑
            </button>
            <button type="button" class="debug-search-button border-0 bg-transparent" :aria-label="words.searchNext" @click="searchNext">
              ↓
            </button>
            <span v-if="searchResult === 'missing'" class="debug-search-state" role="status">
              {{ words.searchNoResults }}
            </span>
            <button type="button" class="debug-search-button border-0 bg-transparent" :aria-label="words.searchClose" @click="closeSearch()">
              ×
            </button>
          </div>
          <span class="debug-hint">{{ words.hintOpen }}</span>
          <details class="debug-tools">
            <summary class="debug-tools-summary" :aria-label="words.tools">
              ⋯
            </summary>
            <div class="debug-tools-popover">
              <button type="button" class="debug-action border-0 bg-transparent" @click="setPaused(!paused)">
                {{ paused ? words.resume : words.pause }}
              </button>
              <button type="button" class="debug-action border-0 bg-transparent" @click="clear">
                {{ words.clear }}
              </button>
              <button type="button" class="debug-action border-0 bg-transparent" @click="copy">
                {{ copyLabel }}
              </button>
            </div>
          </details>
        </div>
        <div class="debug-term-wrap">
          <div ref="host" class="debug-term" />
          <div v-if="lineCount === 0" class="debug-empty">
            {{ words.empty }}
          </div>
        </div>
        <div class="debug-status" role="status" aria-live="polite">
          <span v-if="paused">{{ words.paused }}<template v-if="pausedLines"> · {{ words.newLines(pausedLines) }}</template></span>
          <span v-else-if="unread">{{ words.newLines(unread) }}</span>
          <span v-else-if="!atLatest">{{ words.viewingHistory }}</span>
          <span v-else aria-hidden="true">&nbsp;</span>
          <button v-if="!atLatest" type="button" class="debug-jump border-0 bg-transparent" @click="jumpToLatest">
            {{ words.jumpLatest }}
          </button>
        </div>
      </section>
    </div>
  </Teleport>
  <AppDialog v-if="selectedMetadata" :open="metadataVisible" :title="words.metadata" drawer @cancel="closeMetadata" @closed="finishMetadataClose">
    <dl class="text-sm m-0 gap-x-3 gap-y-2 grid grid-cols-[auto_minmax(0,1fr)]">
      <template v-if="selectedMetadata.traceId">
        <dt class="text-ink-dim">
          {{ words.traceId }}
        </dt>
        <dd class="font-mono m-0 break-all">
          {{ selectedMetadata.traceId }}
        </dd>
      </template>
      <template v-if="selectedMetadata.requestId">
        <dt class="text-ink-dim">
          {{ words.requestId }}
        </dt>
        <dd class="font-mono m-0 break-all">
          {{ selectedMetadata.requestId }}
        </dd>
      </template>
      <dt class="text-ink-dim">
        {{ words.peer }}
      </dt>
      <dd class="font-mono m-0 break-all">
        {{ selectedMetadata.peer }}
      </dd>
      <dt class="text-ink-dim">
        {{ words.event }}
      </dt>
      <dd class="font-mono m-0 break-all">
        {{ selectedMetadata.label }}
      </dd>
    </dl>
  </AppDialog>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, useTemplateRef, watch } from 'vue'
import { useAnimatedDialog } from '../composables/use-animated-dialog'
import { useBottomSheetDrag } from '../composables/use-bottom-sheet-drag'
import { useWireConsole } from '../debug/use-wire-console'
import { messages } from '../messages'
import AppDialog from './AppDialog.vue'
import BottomSheetHandle from './BottomSheetHandle.vue'
import '../debug/bubble.css'
import '../debug/toolbar.css'
import '../debug/console.css'
import '../debug/terminal.css'

const host = useTemplateRef<HTMLDivElement>('host')
const bubble = useTemplateRef<HTMLButtonElement>('bubble')
const searchButton = useTemplateRef<HTMLButtonElement>('searchButton')
const searchField = useTemplateRef<HTMLInputElement>('searchField')
const { open, visible, paused, pausedLines, atLatest, filter, peerFilter, peerOptions, unread, lineCount, enabled, words, searchOpen, searchQuery, searchResult, selectedMetadata, openSearch, closeSearch, onSearchKeydown, hide, toggle, clear, copy, copyLabel, jumpToLatest, setPaused, searchPrevious, searchNext, clearMetadata } = useWireConsole(host, bubble, searchButton, searchField)
const drag = useBottomSheetDrag('.debug-sheet', () => visible.value, hide)
const { dragging, offset, resetDrag, stopTracking } = drag
watch(visible, (isVisible) => {
  if (isVisible)
    resetDrag()
  else
    stopTracking()
})
onBeforeUnmount(stopTracking)
const { visible: metadataVisible, close: closeMetadata, finishClose: finishMetadataClose } = useAnimatedDialog(120, clearMetadata, {
  requested: computed(() => open.value && !!selectedMetadata.value)
})
defineExpose({
  hide,
  isVisible: () => visible.value
})
</script>
