<style scoped>
.settings-group {
  gap: 0;
  border: 1px solid var(--synra-line);
  border-radius: var(--synra-radius-surface);
  background: var(--synra-surface);
}
</style>

<template>
  <section class="stack gap-2 min-w-0" :aria-labelledby="id">
    <h2 :id="id" class="text-sm text-ink-dim font-semibold m-0">
      {{ title }}
    </h2>
    <div class="settings-group synra-list divide-line divide-y">
      <slot />
    </div>
  </section>
</template>

<script setup lang="ts">
import { useId } from 'vue'

defineProps<{ title: string }>()
const id = useId()
</script>
