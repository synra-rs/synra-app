<style scoped>
.app-bottom-sheet-handle {
  display: grid;
  flex: none;
  place-items: center;
  height: 2rem;
  cursor: grab;
  touch-action: none;
  user-select: none;
}

.app-bottom-sheet-handle::before {
  width: clamp(3rem, 16%, 4.5rem);
  height: 0.25rem;
  border-radius: var(--synra-radius-pill);
  background: var(--synra-ink-dim);
  opacity: 0.55;
  content: '';
}

.app-bottom-sheet-handle-dragging {
  cursor: grabbing;
}
</style>

<template>
  <div
    class="app-bottom-sheet-handle"
    :class="{ 'app-bottom-sheet-handle-dragging': drag.dragging.value }"
    aria-hidden="true"
    @pointerdown="drag.startDrag"
    @pointermove="drag.moveDrag"
    @pointerup="drag.finishDrag"
    @pointercancel="drag.cancelDrag"
    @lostpointercapture="drag.cancelDrag"
  />
</template>

<script setup lang="ts">
import type { useBottomSheetDrag } from '../composables/use-bottom-sheet-drag'

defineProps<{ drag: ReturnType<typeof useBottomSheetDrag> }>()
</script>
