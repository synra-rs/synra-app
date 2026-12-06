<style scoped>
progress {
  flex: 1 1 8rem;
  min-width: 5rem;
  height: 0.55rem;
  accent-color: var(--synra-primary);
}
</style>

<template>
  <section v-if="transfers.length" class="stack gap-2 min-w-0">
    <h2 class="text-base font-semibold m-0">
      {{ messages.home.inFlight.title }}
    </h2>
    <ul class="synra-list">
      <li v-for="transfer in transfers" :key="transfer.transferId" class="synra-row">
        <div class="stack gap-2 min-w-0 w-full">
          <div class="row-between flex-wrap gap-2">
            <div class="stack gap-0.5 min-w-0">
              <strong class="break-words">{{ transfer.fileName || transfer.peerName }}</strong>
              <span v-if="transfer.fileName" class="text-sm text-ink-dim break-words">{{ model.directionOf(transfer) }} · {{ transfer.peerName }}</span>
            </div>
            <div class="synra-actions">
              <span class="synra-pill">{{ model.stateLabel(transfer) }}</span>
              <button
                type="button"
                class="synra-button"
                data-variant="quiet"
                :aria-haspopup="model.askBeforeCancel.value ? 'dialog' : undefined"
                :aria-busy="model.cancelling.has(transfer.transferId)"
                :disabled="model.cancelling.has(transfer.transferId)"
                @click="requestCancel(transfer)"
              >
                {{ messages.home.inFlight.cancel }}
              </button>
            </div>
          </div>
          <div class="row flex-wrap gap-2">
            <progress
              :value="transfer.totalBytes > 0 ? model.percentOf(transfer) : undefined"
              max="100"
              :aria-label="transfer.fileName || transfer.peerName"
              :aria-valuetext="model.progressLabel(transfer)"
            />
            <span class="text-sm text-ink-dim">
              {{ model.progressLabel(transfer) }}<template v-if="transfer.totalBytes > 0"> · {{ model.percentOf(transfer) }}%</template>
            </span>
          </div>
        </div>
      </li>
    </ul>
    <AppDialog v-if="pending" :open="visible" :title="messages.home.inFlight.confirm" :width="430" @cancel="close" @closed="finishClose">
      <p class="text-base m-0 break-words">
        {{ pending.fileName || pending.peerName }}
      </p>
      <template #footer>
        <button type="button" class="synra-button" @click="close">
          {{ messages.home.inFlight.keep }}
        </button>
        <button type="button" class="synra-button" data-variant="danger" @click="confirmCancel">
          {{ messages.home.inFlight.abandon }}
        </button>
      </template>
    </AppDialog>
  </section>
</template>

<script setup lang="ts">
import type { TransferSnapshot } from '@synra/protocol'
import type { useHomePage } from '../../composables/use-home-page'
import { computed, shallowRef, watch } from 'vue'
import { useAnimatedDialog } from '../../composables/use-animated-dialog'
import { messages } from '../../messages'
import AppDialog from '../AppDialog.vue'

const props = defineProps<{
  model: Pick<ReturnType<typeof useHomePage>, 'askBeforeCancel' | 'cancelTransfer' | 'cancelling' | 'directionOf' | 'percentOf' | 'progressLabel' | 'stateLabel'>
  transfers: readonly TransferSnapshot[]
}>()
const pending = shallowRef<TransferSnapshot>()
const { visible, close, leave, finishClose } = useAnimatedDialog(60, () => pending.value = undefined, {
  requested: computed(() => !!pending.value)
})
watch(() => props.transfers, (transfers) => {
  if (pending.value && !transfers.some(transfer => transfer.transferId === pending.value?.transferId))
    pending.value = undefined
})

function requestCancel(transfer: TransferSnapshot): void {
  if (props.model.askBeforeCancel.value)
    pending.value = transfer
  else
    void props.model.cancelTransfer(transfer)
}

function confirmCancel(): void {
  const transfer = pending.value
  if (!transfer)
    return
  leave(() => {
    pending.value = undefined
    void props.model.cancelTransfer(transfer)
  })
}
</script>
