<template>
  <DetailsButton :title="messages.home.received.detailsTitle" :label="messages.home.received.details">
    <dl class="text-sm m-0 stack gap-4">
      <div v-if="intent.pluginId" class="stack gap-1">
        <dt class="text-ink-dim">
          {{ messages.plugins.pluginId }}
        </dt>
        <dd class="font-mono m-0 select-text break-all">
          {{ intent.pluginId }}
        </dd>
      </div>
      <div v-if="intent.startedAtMs !== undefined" class="stack gap-1">
        <dt class="text-ink-dim">
          {{ messages.home.received.startedAt }}
        </dt>
        <dd class="font-mono m-0">
          {{ formatTime(intent.startedAtMs, true) }}
        </dd>
      </div>
      <div v-if="intent.traceId" class="stack gap-1">
        <dt class="text-ink-dim">
          {{ messages.home.received.trace }}
        </dt>
        <dd class="m-0 row-between flex-wrap gap-2">
          <span ref="trace" class="font-mono min-w-0 select-text break-all">{{ intent.traceId }}</span>
          <AButton size="small" @click="copyTrace(intent.traceId)">
            {{ copyLabel }}
          </AButton>
        </dd>
      </div>
    </dl>
  </DetailsButton>
</template>

<script setup lang="ts">
import type { IntentSnapshot } from '@synra/protocol'
import { Button as AButton } from 'ant-design-vue'
import { computed, onScopeDispose, ref } from 'vue'
import { messages } from '../../messages'
import { formatTime } from '../../utils/locale-format'
import DetailsButton from '../DetailsButton.vue'

defineProps<{ intent: IntentSnapshot }>()
const trace = ref<HTMLElement>()
const copyState = ref<'copied' | 'selected'>()
const copyLabel = computed(() => {
  const words = messages.home.received
  if (copyState.value === 'selected')
    return words.selectInstead
  return copyState.value === 'copied'
    ? words.copied
    : words.copy
})
let reset: number | undefined

function showCopyState(state: 'copied' | 'selected', duration: number): void {
  window.clearTimeout(reset)
  copyState.value = state
  reset = window.setTimeout(() => copyState.value = undefined, duration)
}

async function copyTrace(id: string): Promise<void> {
  const node = trace.value
  if (!node)
    return
  try {
    await navigator.clipboard.writeText(id)
    if (node.isConnected)
      showCopyState('copied', 2000)
  }
  catch {
    if (!node.isConnected)
      return
    const range = document.createRange()
    range.selectNodeContents(node)
    const selection = window.getSelection()
    selection?.removeAllRanges()
    selection?.addRange(range)
    showCopyState('selected', 4000)
  }
}

onScopeDispose(() => window.clearTimeout(reset))
</script>
