<style scoped>
.search-entry {
  min-height: 2.375rem;
  text-align: start;
}

.search-entry__shortcut {
  margin-inline-start: auto;
  color: var(--synra-ink-dim);
  font: inherit;
  font-size: 0.75rem;
}

@media (any-pointer: coarse) {
  .search-entry {
    min-width: 2.75rem;
    min-height: 2.75rem;
  }

  .search-entry__shortcut {
    display: none;
  }
}
</style>

<template>
  <button
    v-if="openSearch"
    type="button"
    class="synra-button search-entry"
    :data-variant="showLabel ? undefined : 'quiet'"
    :aria-label="messages.search.title"
    :title="messages.search.shortcutHint"
    aria-haspopup="dialog"
    aria-keyshortcuts="Control+K Meta+K"
    data-testid="search-entry"
    @click="search"
  >
    <span :class="icons.search" aria-hidden="true" />
    <template v-if="showLabel">
      {{ messages.search.title }}
      <kbd class="search-entry__shortcut" aria-hidden="true">{{ messages.search.shortcut }}</kbd>
    </template>
  </button>
</template>

<script setup lang="ts">
import { inject } from 'vue'
import { icons } from '../app/icon-map'
import { openSearchKey } from '../app/search-entry'
import { messages } from '../messages'

defineProps<{ showLabel?: boolean }>()
const openSearch = inject(openSearchKey, undefined)

function search(event: MouseEvent): void {
  if (event.currentTarget instanceof HTMLElement)
    openSearch?.(event.currentTarget)
}
</script>
