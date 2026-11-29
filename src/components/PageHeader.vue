<style scoped>
@media (any-pointer: coarse) {
  .page-header-search::after {
    inset-inline: -0.375rem;
  }
}
</style>

<template>
  <header class="row-between gap-2 min-h-11 min-w-0 sm:gap-3">
    <h1 class="text-lg leading-tight font-semibold m-0 flex-1 min-w-0">
      {{ title }}
    </h1>
    <div v-if="$slots.default || (showSearch && openSearch)" class="row flex-wrap gap-2 min-w-0 justify-end">
      <slot />
      <ATooltip v-if="showSearch && openSearch" placement="bottomRight">
        <template #title>
          {{ messages.search.shortcutHint }}<code>{{ messages.search.shortcut }}</code>
        </template>
        <AButton
          type="text"
          size="small"
          class="page-header-search synra-icon-button touch-row-action shrink-0"
          :aria-label="messages.search.title"
          aria-haspopup="dialog"
          data-testid="search-entry"
          @click="search"
        >
          <template #icon>
            <span :class="icons.search" aria-hidden="true" />
          </template>
        </AButton>
      </ATooltip>
    </div>
  </header>
</template>

<script setup lang="ts">
import { Button as AButton, Tooltip as ATooltip } from 'ant-design-vue'
import { inject } from 'vue'
import { icons } from '../app/icon-map'
import { openSearchKey } from '../app/search-entry'
import { messages } from '../messages'

defineProps<{ title: string, showSearch?: boolean }>()
const openSearch = inject(openSearchKey, undefined)

function search(event: MouseEvent): void {
  const trigger = event.currentTarget
  openSearch?.(trigger instanceof HTMLElement
    ? trigger
    : undefined)
}
</script>
