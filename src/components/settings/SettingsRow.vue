<style scoped>
.settings-feedback-slot:empty {
  display: none;
}
</style>

<template>
  <div
    class="py-3 gap-x-3 gap-y-2 grid min-h-11 min-w-0 items-center sm:gap-x-6 sm:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]"
    :class="stacked ? 'grid-cols-[minmax(0,1fr)]' : 'grid-cols-[minmax(0,1fr)_auto]'"
  >
    <div class="stack gap-1 min-w-0">
      <label v-if="forId" :for="forId" class="text-base font-medium">{{ label }}</label>
      <span v-else class="text-base font-medium">{{ label }}</span>
      <p v-if="description" class="text-sm text-ink-dim leading-relaxed m-0">
        {{ description }}
      </p>
    </div>
    <div class="stack gap-2 min-w-0 [&_.ant-select]:max-w-full sm:items-end" :class="stacked ? 'items-start' : 'items-end'">
      <slot />
    </div>
    <div v-if="$slots.feedback" class="settings-feedback-slot col-span-full min-w-0">
      <slot name="feedback" />
    </div>
  </div>
</template>

<script setup lang="ts">
defineProps<{ label: string, description?: string | undefined, forId?: string | undefined, stacked?: boolean }>()
</script>
