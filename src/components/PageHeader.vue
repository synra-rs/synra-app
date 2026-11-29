<template>
  <header class="row-between gap-2 min-h-11 min-w-0 sm:gap-3">
    <h1 class="text-lg leading-tight font-semibold m-0 flex-1 min-w-0">
      {{ title }}
    </h1>
    <div v-if="$slots.default || showSearch" class="row flex-wrap gap-2 min-w-0 justify-end">
      <slot />
      <SearchEntryButton v-if="showSearch" />
    </div>
  </header>
</template>

<script setup lang="ts">
import { computed, inject } from 'vue'
import { openSearchKey } from '../app/search-entry'
import { useViewportLayout } from '../app/viewport'
import SearchEntryButton from './SearchEntryButton.vue'

defineProps<{ title: string }>()
const openSearch = inject(openSearchKey, undefined)
const layout = useViewportLayout()
const showSearch = computed(() => !!openSearch && layout.value.navigation === 'bottom')
</script>
