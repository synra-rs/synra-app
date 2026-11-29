<template>
  <AppDialog v-slot="{ isDrawer }" :open="visible" :width="420" :title="messages.devices.pairingWith(pairing.peerName)" :closable="!pairing.busy" :mask-closable="canDismissOutcome" :keyboard="!pairing.busy" @cancel="pairing.close">
    <div class="stack gap-4" aria-live="polite">
      <template v-if="pairing.snapshot.phase === 'asked' && pairing.snapshot.ask">
        <p class="text-base m-0">
          {{ messages.devices.pairingAsk(pairing.snapshot.ask.displayName) }}
        </p>
        <output class="text-xl font-mono m-0 py-2 text-center" :aria-label="messages.devices.pairingCode">{{ pairing.snapshot.ask.code }}</output>
        <div class="row flex-wrap gap-2 justify-end">
          <AButton type="text" danger class="me-auto" :disabled="pairing.busy" @click="pairing.respond(false, true)">
            {{ messages.devices.pairingBlock }}
          </AButton>
          <AButton :disabled="pairing.busy" @click="pairing.respond(false)">
            {{ messages.devices.pairingRefuse }}
          </AButton>
          <AButton type="primary" :disabled="pairing.busy" @click="pairing.respond(true)">
            {{ messages.devices.pairingAccept }}
          </AButton>
        </div>
      </template>
      <template v-else-if="pairing.snapshot.phase === 'waiting' && pairing.snapshot.offer">
        <p class="text-base m-0">
          {{ messages.devices.pairingWaiting(pairing.snapshot.offer.displayName) }}
        </p>
        <output class="text-xl font-mono m-0 py-2 text-center" :aria-label="messages.devices.pairingCode">{{ pairing.snapshot.offer.code }}</output>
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
        <AButton v-if="router && pairing.snapshot.outcome === 'paired'" type="primary" class="touch-row-action" @click="viewPlugins">
          {{ messages.devices.viewPlugins }}
        </AButton>
        <AButton v-if="pairing.snapshot.phase === 'waiting'" :loading="pairing.busy" :disabled="pairing.busy" @click="pairing.cancel">
          {{ messages.devices.pairingWithdraw }}
        </AButton>
        <AButton v-else-if="!isDrawer" :type="pairing.snapshot.outcome === 'paired' ? 'default' : 'primary'" :disabled="pairing.busy" @click="pairing.close">
          {{ messages.devices.pairingClose }}
        </AButton>
      </div>
    </div>
  </AppDialog>
</template>

<script setup lang="ts">
import { Button as AButton } from 'ant-design-vue'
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
