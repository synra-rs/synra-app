<template>
  <AButton type="text" size="small" class="touch-row-action shrink-0 self-start" aria-haspopup="dialog" @click="open = true">
    {{ label ?? title }}
  </AButton>
  <AppDialog v-if="open" :open="visible" :title="title" drawer @cancel="close" @closed="finishClose">
    <slot />
  </AppDialog>
</template>

<script setup lang="ts">
import { Button as AButton } from 'ant-design-vue'
import { ref } from 'vue'
import { useAnimatedDialog } from '../composables/use-animated-dialog'
import AppDialog from './AppDialog.vue'

const props = withDefaults(defineProps<{ title: string, label?: string, priority?: number }>(), { priority: 20 })
const open = ref(false)
const { visible, close, finishClose } = useAnimatedDialog(props.priority, () => {
  open.value = false
}, { requested: open })
</script>
