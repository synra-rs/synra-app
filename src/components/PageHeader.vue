<template>
  <header class="app-heading">
    <h1>
      {{ title }}
    </h1>
    <div v-if="$slots.default || showSearch" class="app-heading__actions synra-actions">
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
