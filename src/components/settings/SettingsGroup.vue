<template>
  <section class="stack gap-2 min-w-0">
    <h3 class="text-sm text-ink-dim font-semibold m-0">
      {{ title }}
    </h3>
    <div class="px-3 border border-line rounded-surface bg-surface stack min-w-0 divide-line divide-y sm:px-4">
      <slot />
    </div>
  </section>
</template>

<script setup lang="ts">
defineProps<{ title: string }>()
</script>
