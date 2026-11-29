<style scoped>
.page-tabs :deep(.ant-tabs-content-holder) {
  min-width: 0;
}

.page-tabs :deep(.ant-tabs-tab) {
  min-height: var(--synra-control-touch);
}
</style>

<template>
  <ATabs
    class="page-tabs min-w-0"
    :active-key="activeKey"
    :animated="false"
    :tab-position="vertical ? 'left' : 'top'"
    :tab-bar-gutter="vertical ? 0 : 16"
    @change="emit('change', $event)"
  >
    <template v-if="compactPicker && layout.navigation === 'bottom'" #renderTabBar="{ id }">
      <div class="mb-4 stack gap-1">
        <label :for="`${id}-category`" class="text-sm text-ink-dim">{{ compactPicker.label }}</label>
        <ASelect :id="`${id}-category`" class="w-full" :aria-label="compactPicker.label" :value="activeKey" :options="compactPicker.options" @change="selectCompact" />
        <span :id="`${id}-tab-${activeKey}`" hidden>{{ compactPicker.options.find(option => option.value === activeKey)?.label }}</span>
      </div>
    </template>
    <slot />
  </ATabs>
</template>

<script setup lang="ts">
import { Select as ASelect, Tabs as ATabs } from 'ant-design-vue'
import { computed } from 'vue'
import { useViewportLayout } from '../app/viewport'

const props = defineProps<{
  activeKey: string | number
  horizontal?: boolean
  compactPicker?: { label: string, options: { value: string | number, label: string }[] }
}>()
const emit = defineEmits<{ change: [key: string | number] }>()
const layout = useViewportLayout()
const vertical = computed(() => !props.horizontal && layout.value.size === 'wide')

function selectCompact(value: unknown): void {
  if (typeof value === 'string' || typeof value === 'number')
    emit('change', value)
}
</script>
