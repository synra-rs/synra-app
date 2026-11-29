<style scoped>
.search-entry-labeled.ant-btn {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  padding-inline: 1.5rem;
}

@media (any-pointer: coarse) {
  .search-entry::after {
    inset-inline: -0.375rem;
  }
}
</style>

<template>
  <ATooltip v-if="openSearch" placement="bottom">
    <template #title>
      {{ messages.search.shortcutHint }} <code>{{ messages.search.shortcut }}</code>
    </template>
    <AButton
      type="text"
      :size="showLabel ? 'middle' : 'small'"
      class="search-entry touch-row-action shrink-0"
      :class="showLabel ? 'search-entry-labeled w-full' : 'synra-icon-button'"
      :aria-label="messages.search.title"
      aria-haspopup="dialog"
      data-testid="search-entry"
      @click="search"
    >
      <template #icon>
        <span :class="icons.search" aria-hidden="true" />
      </template>
      <template v-if="showLabel">
        {{ messages.search.title }}
      </template>
    </AButton>
  </ATooltip>
</template>

<script setup lang="ts">
import { Button as AButton, Tooltip as ATooltip } from 'ant-design-vue'
import { inject } from 'vue'
import { icons } from '../app/icon-map'
import { openSearchKey } from '../app/search-entry'
import { messages } from '../messages'

defineProps<{ showLabel?: boolean }>()
const openSearch = inject(openSearchKey, undefined)

function search(event: MouseEvent): void {
  const trigger = event.currentTarget
  openSearch?.(trigger instanceof HTMLElement
    ? trigger
    : undefined)
}
</script>
