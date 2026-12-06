<style scoped>
.settings-row {
  display: grid;
  min-block-size: 3.25rem;
  grid-template-columns: minmax(0, 1fr) minmax(0, auto);
  align-items: center;
  gap: 0.5rem 1rem;
  padding-block: 0.625rem;
}

.settings-control {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 0.5rem;
  min-inline-size: 0;
}

.settings-row.stacked {
  grid-template-columns: minmax(0, 1fr);
}

.stacked .settings-control {
  align-items: flex-start;
}

.settings-feedback-slot {
  grid-column: 1 / -1;
  min-inline-size: 0;
}

.settings-feedback-slot:empty {
  display: none;
}
</style>

<template>
  <div class="settings-row" :class="{ stacked }">
    <div class="stack gap-1 min-w-0">
      <label v-if="forId" :for="forId" class="text-base font-medium">{{ label }}</label>
      <span v-else class="text-base font-medium">{{ label }}</span>
      <p v-if="description" class="text-sm text-ink-dim leading-relaxed m-0">
        {{ description }}
      </p>
    </div>
    <div class="settings-control">
      <slot />
    </div>
    <div v-if="$slots.feedback" class="settings-feedback-slot">
      <slot name="feedback" />
    </div>
  </div>
</template>

<script setup lang="ts">
defineProps<{ label: string, description?: string | undefined, forId?: string | undefined, stacked?: boolean }>()
</script>
