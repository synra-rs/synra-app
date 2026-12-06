<style scoped>
.synra-switch[aria-busy='true'] {
  opacity: 0.68;
  cursor: progress;
}
</style>

<template>
  <input
    type="checkbox"
    role="switch"
    :aria-label="label"
    class="synra-switch"
    :checked="checked"
    :disabled="disabled"
    :aria-disabled="busy || undefined"
    :aria-busy="busy || undefined"
    @change="change"
  >
</template>

<script setup lang="ts">
const props = defineProps<{ label: string, checked: boolean, disabled?: boolean, busy?: boolean }>()
const emit = defineEmits<{ change: [checked: boolean] }>()

function change(event: Event): void {
  const control = event.target as HTMLInputElement
  const next = control.checked
  // Keep the last confirmed value until the caller verifies the write.
  control.checked = props.checked
  if (!props.disabled && !props.busy)
    emit('change', next)
}
</script>
