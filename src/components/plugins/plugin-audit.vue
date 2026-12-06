<template>
  <section class="stack gap-2 min-w-0" :aria-label="messages.plugins.audit.title" data-plugin-audit>
    <h3 ref="summary" tabindex="-1" class="sr-only">
      {{ messages.plugins.audit.title }}
    </h3>
    <ErrorNotice v-if="error" :code="error.code" :actions="error.actions" @retry="retryAudit" />
    <p v-if="loading" role="status" class="text-sm text-ink-dim m-0">
      {{ messages.plugins.audit.loading }}
    </p>
    <ul v-if="rows?.length" class="text-sm m-0 p-0 list-none stack gap-3">
      <li v-for="(entry, index) in rows" :key="`${entry.atMs}-${entry.capability}-${index}`" class="stack gap-1 min-w-0">
        <div class="row flex-wrap gap-2 min-w-0">
          <span class="font-mono min-w-0 whitespace-normal break-all">{{ entry.capability }}</span>
          <span :class="entry.allowed ? 'text-ink-dim' : 'text-danger'">
            {{ entry.allowed ? messages.plugins.audit.allowed : messages.plugins.audit.refused }}
          </span>
          <span class="text-ink-dim">{{ formatTime(entry.atMs) }}</span>
        </div>
        <span v-if="!entry.allowed && entry.reason" class="text-ink-dim font-mono break-all">{{ entry.reason }}</span>
        <DetailsButton :title="messages.plugins.audit.details" :priority="25">
          <div class="text-ink-dim pt-1 stack gap-1 min-w-0">
            <time :datetime="new Date(entry.atMs).toISOString()" class="break-all">{{ new Date(entry.atMs).toISOString() }}</time>
            <span v-if="entry.elapsedMs !== undefined">{{ messages.plugins.audit.elapsed(entry.elapsedMs) }}</span>
            <span v-if="entry.traceId" class="font-mono break-all">{{ messages.plugins.audit.trace }} {{ entry.traceId }}</span>
          </div>
        </DetailsButton>
      </li>
    </ul>
    <p v-else-if="rows !== undefined && !loading && !error" class="text-sm text-ink-dim m-0">
      {{ messages.plugins.audit.empty }}
    </p>
    <div v-if="rows?.length" class="row flex-wrap gap-2">
      <button v-if="!done" type="button" class="synra-button" :aria-busy="busy === 'more'" :disabled="(busy !== undefined || confirming) || (busy === 'more')" @click="loadMore">
        {{ messages.plugins.audit.more }}
      </button>
      <button ref="clearButton" type="button" data-variant="danger" class="synra-button" :disabled="busy !== undefined || confirming" @click="askClear">
        {{ messages.plugins.audit.clear }}
      </button>
    </div>
    <AppDialog :open="confirmVisible" :over-drawer="!!parentLayer" :title="messages.plugins.audit.clear" :closable="!clearing" :mask-closable="!clearing" :keyboard="!clearing" @cancel="cancelClear" @closed="finishConfirm">
      <p class="text-sm m-0">
        {{ messages.plugins.audit.clearDetail }}
      </p>
      <ErrorNotice v-if="error" :code="error.code" :actions="error.actions" @retry="retryAudit" />
      <template #footer="{ isDrawer }">
        <button v-if="!isDrawer" ref="cancelButton" type="button" class="synra-button" :disabled="clearing" @click="cancelClear">
          {{ messages.plugins.audit.cancel }}
        </button>
        <button type="button" data-variant="danger" class="synra-button" :aria-busy="clearing" :disabled="clearing" @click="confirmClear">
          {{ messages.plugins.audit.confirmClear }}
        </button>
      </template>
    </AppDialog>
  </section>
</template>

<script setup lang="ts">
import { nextTick, ref, toRef, watch } from 'vue'
import { kernel } from '../../app/kernel'
import { useAnimatedDialog } from '../../composables/use-animated-dialog'
import { usePluginAudit } from '../../features/plugins/audit-state'
import { messages } from '../../messages'
import { formatTime } from '../../utils/locale-format'
import AppDialog from '../AppDialog.vue'
import DetailsButton from '../DetailsButton.vue'
import ErrorNotice from '../ErrorNotice.vue'

const props = defineProps<{ pluginId: string, active: boolean, parentLayer?: symbol }>()
const { rows, done, error, busy, loading, clearing, setExpanded, loadMore, clear, retry, retryOperation } = usePluginAudit(kernel, toRef(props, 'pluginId'), toRef(props, 'active'))
const confirming = ref(false)
const summary = ref<HTMLElement>()
const clearButton = ref<HTMLButtonElement>()
const cancelButton = ref<HTMLButtonElement>()
const { visible: confirmVisible, close: cancelClear, leave: leaveConfirm, finishClose: finishConfirm } = useAnimatedDialog(60, () => releaseConfirm(clearButton.value), {
  requested: confirming,
  canClose: () => !clearing.value,
  layer: { parent: props.parentLayer }
})

watch([
  () => props.active,
  () => props.pluginId
], () => {
  confirming.value = false
})

watch(() => props.active, active => void setExpanded(active), { immediate: true })

async function askClear(): Promise<void> {
  confirming.value = true
  await nextTick()
  cancelButton.value?.focus()
}

async function releaseConfirm(target?: HTMLElement): Promise<void> {
  confirming.value = false
  await nextTick()
  target?.focus()
}

async function confirmClear(): Promise<void> {
  if (await clear())
    leaveConfirm(() => releaseConfirm(summary.value))
}

async function retryAudit(): Promise<void> {
  if (retryOperation.value === 'clear') {
    if (confirming.value)
      await confirmClear()
    else
      await askClear()
  }
  else {
    await retry()
  }
}
</script>
