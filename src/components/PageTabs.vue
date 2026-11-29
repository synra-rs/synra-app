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
    :tab-position="layout.size === 'wide' ? 'left' : 'top'"
    :tab-bar-gutter="layout.size === 'wide' ? 0 : 16"
    @change="emit('change', $event)"
  >
    <slot />
  </ATabs>
</template>

<script setup lang="ts">
import { Tabs as ATabs } from 'ant-design-vue'
import { useViewportLayout } from '../app/viewport'

defineProps<{ activeKey: string | number }>()
const emit = defineEmits<{ change: [key: string | number] }>()
const layout = useViewportLayout()
</script>
