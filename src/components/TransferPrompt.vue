<style scoped>
.transfer-prompt {
  top: max(1rem, env(safe-area-inset-top));
  right: max(1rem, env(safe-area-inset-right));
  width: min(24rem, calc(100vw - 2rem - env(safe-area-inset-left) - env(safe-area-inset-right)));
  max-height: calc(100dvh - 2rem - env(safe-area-inset-top) - env(safe-area-inset-bottom));
}
</style>

<template>
  <section v-if="prompt" v-show="visible" ref="panel" class="transfer-prompt ring-warning p-4 overscroll-contain rounded-surface bg-surface stack gap-3 min-w-0 ring-1 shadow-lg fixed z-50 overflow-y-auto" aria-labelledby="transfer-prompt-title" tabindex="-1">
    <div class="stack gap-1" role="status" aria-live="polite" aria-atomic="true">
      <h2 id="transfer-prompt-title" class="text-base font-medium m-0">
        {{ messages.transfers.prompt.title }}
      </h2>
      <span v-if="offered.length > 1" class="text-sm text-ink-dim">{{ messages.transfers.prompt.pending(offered.length) }}</span>
      <span class="text-base font-medium break-words">{{ prompt.peerName }}</span>
      <span class="text-base break-all line-clamp-2">{{ prompt.fileName }}</span>
    </div>
    <DetailsButton :key="prompt.transferId" :title="messages.transfers.prompt.details" :priority="85">
      <dl class="m-0 pt-2 stack gap-1">
        <dt>{{ messages.transfers.prompt.fileName }}</dt>
        <dd class="m-0 break-all">
          {{ prompt.fileName }}
        </dd>
        <dt>{{ messages.transfers.prompt.deviceId }}</dt>
        <dd class="font-mono m-0 break-all">
          {{ prompt.peerDevice }}
        </dd>
        <dt>{{ messages.transfers.prompt.transferId }}</dt>
        <dd class="font-mono m-0 break-all">
          {{ prompt.transferId }}
        </dd>
      </dl>
    </DetailsButton>
    <p class="text-sm text-ink-dim m-0">
      {{ messages.transfers.prompt.detail }}
    </p>
    <label class="row gap-2 items-start">
      <input v-model="always" type="checkbox" :disabled="busy || answered">
      <span>{{ messages.transfers.prompt.always }}</span>
    </label>
    <ErrorNotice v-if="replyError" :code="replyError.code" :actions="withoutRetry(replyError.actions)" />
    <div v-if="!answered" class="row flex-wrap gap-2">
      <button type="button" data-variant="primary" class="synra-button" :aria-busy="pending?.id === prompt.transferId && pending.accept" :disabled="busy" @click="answer(true)">
        {{ messages.transfers.prompt.accept }}
      </button>
      <button ref="rejectButton" type="button" class="synra-button" :aria-busy="pending?.id === prompt.transferId && !pending.accept" :disabled="busy" @click="answer(false)">
        {{ messages.transfers.prompt.reject }}
      </button>
    </div>
    <p v-else class="text-sm text-ink-dim m-0" role="status">
      {{ messages.transfers.prompt.answered }}
    </p>
    <div class="stack gap-2">
      <ErrorNotice v-if="statusError" :code="statusError.code" :actions="withoutRetry(statusError.actions)" />
      <button v-if="replyError || statusError || answered" type="button" class="synra-button" :aria-busy="reading" :disabled="busy || reading" @click="checkStatus">
        {{ messages.transfers.prompt.checkStatus }}
      </button>
    </div>
  </section>
</template>

<script setup lang="ts">
import type { IpcError, SuggestedAction } from '@synra/protocol'
import { computed, nextTick, onUnmounted, ref, watch } from 'vue'
import { kernel } from '../app/kernel'
import { messages } from '../messages'
import { useDialogVisibility } from '../stores/dialogs'
import { useIntentsStore } from '../stores/intents'
import DetailsButton from './DetailsButton.vue'
import ErrorNotice from './ErrorNotice.vue'

const intents = useIntentsStore()
const offered = computed(() => intents.transfers.filter(entry => entry.direction === 'receive' && entry.state === 'offered'))
const prompt = computed(() => offered.value[0])
const visible = useDialogVisibility(computed(() => !!prompt.value), 80)
const pending = ref<{ id: string, accept: boolean }>()
const busy = computed(() => pending.value !== undefined)
const always = ref(false)
const answeredId = ref<string>()
const answered = computed(() => answeredId.value === prompt.value?.transferId && answeredId.value !== undefined)
const replyError = ref<IpcError>()
const statusError = ref<IpcError>()
const reading = ref(false)
const panel = ref<HTMLElement>()
const rejectButton = ref<HTMLButtonElement>()
let disposed = false

function withoutRetry(actions?: readonly SuggestedAction[]): readonly SuggestedAction[] {
  return actions?.filter(action => action.kind !== 'retry') ?? []
}

watch(() => prompt.value?.transferId, (id) => {
  const hadFocus = panel.value?.contains(document.activeElement)
  always.value = false
  answeredId.value = undefined
  replyError.value = undefined
  statusError.value = undefined
  if (id && hadFocus) {
    void nextTick(() => {
      if (!disposed && prompt.value?.transferId === id) {
        if (busy.value)
          panel.value?.focus()
        else
          rejectButton.value?.focus()
      }
    })
  }
}, { flush: 'sync' })

async function answer(accept: boolean): Promise<void> {
  const current = prompt.value
  if (!current || busy.value || answered.value)
    return
  pending.value = { id: current.transferId, accept }
  replyError.value = undefined
  try {
    const result = await kernel.call<null>('transfer_respond', {
      transferId: current.transferId,
      accept,
      remember: accept && always.value
    })
    if (disposed || prompt.value?.transferId !== current.transferId)
      return
    if (result.ok) {
      answeredId.value = current.transferId
      always.value = false
    }
    else {
      replyError.value = result.error
    }
  }
  finally {
    pending.value = undefined
  }
}

async function checkStatus(): Promise<void> {
  const id = prompt.value?.transferId
  if (!id || reading.value || busy.value)
    return
  reading.value = true
  try {
    const result = await intents.readTransfers(kernel)
    if (!disposed && prompt.value?.transferId === id)
      statusError.value = result.ok ? undefined : result.error
  }
  finally {
    reading.value = false
  }
}

onUnmounted(() => {
  disposed = true
})
</script>
