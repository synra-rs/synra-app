<style scoped>
.pairing-code {
  letter-spacing: 0.12em;
}
</style>

<template>
  <AppDialog :open="visible" :width="420" :title="messages.devices.pairingWith(pairing.peerName)" :closable="!pairing.busy" :mask-closable="canDismissOutcome" :keyboard="!pairing.busy" @cancel="pairing.close">
    <div class="stack gap-4" aria-live="polite">
      <template v-if="pairing.snapshot.phase === 'asked' && pairing.snapshot.ask">
        <p class="text-base m-0">
          {{ messages.devices.pairingAsk(pairing.snapshot.ask.displayName) }}
        </p>
        <output class="pairing-code text-2xl font-mono font-semibold m-0 px-4 py-3 text-center rounded-control bg-raised select-text" :aria-label="messages.devices.pairingCode">{{ pairing.snapshot.ask.code }}</output>
        <div class="row flex-wrap gap-2 justify-end">
          <button type="button" data-variant="danger" class="synra-button me-auto" :disabled="pairing.busy" @click="pairing.respond(false, true)">
            {{ messages.devices.pairingBlock }}
          </button>
          <button type="button" class="synra-button" :disabled="pairing.busy" @click="pairing.respond(false)">
            {{ messages.devices.pairingRefuse }}
          </button>
          <button type="button" data-variant="primary" class="synra-button" :disabled="pairing.busy" @click="pairing.respond(true)">
            {{ messages.devices.pairingAccept }}
          </button>
        </div>
      </template>
      <template v-else-if="pairing.snapshot.phase === 'waiting' && pairing.snapshot.offer">
        <p class="text-base m-0">
          {{ messages.devices.pairingWaiting(pairing.snapshot.offer.displayName) }}
        </p>
        <output class="pairing-code text-2xl font-mono font-semibold m-0 px-4 py-3 text-center rounded-control bg-raised select-text" :aria-label="messages.devices.pairingCode">{{ pairing.snapshot.offer.code }}</output>
        <p class="text-sm text-ink-dim m-0">
          {{ messages.devices.pairingWaitingHelp }}
        </p>
      </template>
      <p v-else-if="outcomeText" class="text-base m-0">
        {{ outcomeText }}
      </p>
      <p v-if="pairing.unreachable" class="text-base m-0">
        {{ messages.devices.pairingUnreachable }}
      </p>
      <ErrorNotice v-if="pairing.error" :code="pairing.error.code" :params="pairing.error.params" :actions="pairing.error.actions?.filter(action => action.kind !== 'retry')" />
      <div v-if="pairing.snapshot.phase !== 'asked'" class="row gap-2 justify-end">
        <button v-if="router && pairing.snapshot.outcome === 'paired'" type="button" data-variant="primary" class="synra-button touch-row-action" @click="viewPlugins">
          {{ messages.devices.viewPlugins }}
        </button>
        <button v-if="pairing.snapshot.phase === 'waiting'" type="button" class="synra-button" :aria-busy="pairing.busy" :disabled="pairing.busy" @click="pairing.cancel">
          {{ messages.devices.pairingWithdraw }}
        </button>
        <button v-else type="button" class="synra-button" :data-variant="pairing.snapshot.outcome === 'paired' ? undefined : 'primary'" :disabled="pairing.busy" @click="pairing.close">
          {{ messages.devices.pairingClose }}
        </button>
      </div>
    </div>
  </AppDialog>
</template>

<script setup lang="ts">
import { computed, inject } from 'vue'
import { routerKey } from 'vue-router'
import { messages } from '../messages'
import { useDialogVisibility } from '../stores/dialogs'
import { usePairingStore } from '../stores/pairing'
import AppDialog from './AppDialog.vue'
import ErrorNotice from './ErrorNotice.vue'

const pairing = usePairingStore()
const router = inject(routerKey, null)
async function viewPlugins(): Promise<void> {
  await pairing.close()
  if (!pairing.visible)
    await router?.push('/plugins')
}
const canDismissOutcome = computed(() => !pairing.busy && pairing.snapshot.phase !== 'asked' && pairing.snapshot.phase !== 'waiting')
const visible = useDialogVisibility(computed(() => pairing.visible), 100, () => {
  void pairing.close()
})
const outcomeText = computed(() => {
  switch (pairing.snapshot.outcome) {
    case 'paired': return messages.devices.pairingPaired(pairing.peerName)
    case 'refused': return messages.devices.pairingRefused(pairing.peerName)
    case 'cancelled': return messages.devices.pairingCancelled
    case 'timedOut': return messages.devices.pairingExpired
    default: return undefined
  }
})
</script>
