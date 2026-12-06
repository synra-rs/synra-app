<style scoped>
.device-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: center;
  gap: 0.5rem 0.75rem;
  padding-inline: 0.875rem;
}

.device-icon {
  display: grid;
  flex-shrink: 0;
  place-items: center;
  inline-size: 2.5rem;
  block-size: 2.5rem;
  border-radius: var(--synra-radius-control);
  background: var(--synra-raised, var(--synra-screen));
  color: var(--synra-primary-ink);
  font-size: 1.25rem;
}

.device-status {
  display: inline-flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 0.3rem;
}

.device-status .online {
  color: var(--synra-ok);
}

@media (max-width: 32rem) {
  .device-row--pairable {
    grid-template-columns: minmax(0, 1fr);
  }

  .device-row--pairable .device-actions {
    padding-inline-start: 3.25rem;
  }
}
</style>

<template>
  <li class="device-row synra-row" :class="{ 'device-row--pairable': canPair }">
    <div class="row gap-3 min-w-0">
      <span class="device-icon" aria-hidden="true"><span :class="platformIcon" /></span>
      <div class="stack flex-1 gap-1 min-w-0">
        <h3 class="text-base font-semibold m-0 break-words">
          {{ card.displayName }}
        </h3>
        <div class="text-sm text-ink-dim row flex-wrap gap-x-2 gap-y-1 items-center">
          <span>{{ card.platform }}</span>
          <span v-if="card.blocked" class="synra-pill" data-tone="warning">{{ messages.devices.blocked }}</span>
          <span v-else class="device-status">
            <span :class="card.online ? 'i-carbon-checkmark-filled online' : 'i-carbon-subtract-alt'" aria-hidden="true" />
            {{ card.online ? messages.devices.online : messages.devices.offline }}
          </span>
        </div>
      </div>
    </div>
    <div class="device-actions row flex-wrap gap-2 justify-end">
      <button v-if="canPair" type="button" data-variant="primary" class="synra-button" :aria-label="messages.devices.pairingWith(card.displayName)" @click="emit('pair', card)">
        {{ messages.devices.pairing }}
      </button>
      <button ref="detailsButton" type="button" data-variant="quiet" class="synra-button" :aria-label="messages.devices.detailsFor(card.displayName)" aria-haspopup="dialog" @click="detailsOpen = true">
        {{ messages.devices.details }}
      </button>
    </div>
    <AppDialog v-if="detailsOpen" :open="detailsVisible" :title="card.displayName" :width="480" drawer @cancel="closeDetails" @closed="finishDetailsClose">
      <dl class="text-base m-0 gap-x-4 gap-y-2 grid grid-cols-[auto_minmax(0,1fr)]">
        <dt class="text-ink-dim">
          {{ messages.devices.deviceId }}
        </dt>
        <dd class="font-mono m-0 select-text break-all">
          {{ card.deviceId }}
        </dd>
        <template v-if="card.address">
          <dt class="text-ink-dim">
            {{ messages.devices.address }}
          </dt>
          <dd class="font-mono m-0 break-all">
            {{ card.address }}
          </dd>
        </template>
        <dt class="text-ink-dim">
          {{ messages.devices.lastSeen }}
        </dt>
        <dd class="m-0">
          <time v-if="card.lastSeenMs > 0" :datetime="new Date(card.lastSeenMs).toISOString()">{{ formatDateTime(card.lastSeenMs) }}</time>
          <span v-else>{{ messages.devices.unknownTime }}</span>
        </dd>
      </dl>
      <template v-if="card.paired || card.blocked" #footer>
        <button type="button" data-variant="danger" class="synra-button" @click="emit('forget', card)">
          {{ card.blocked ? messages.devices.unblock : messages.devices.forget }}
        </button>
      </template>
    </AppDialog>
  </li>
</template>

<script setup lang="ts">
import type { DeviceCard } from '@synra/protocol'
import { computed, nextTick, ref, watch } from 'vue'
import { useAnimatedDialog } from '../../composables/use-animated-dialog'
import { messages } from '../../messages'
import { formatDateTime } from '../../utils/locale-format'
import AppDialog from '../AppDialog.vue'

const props = defineProps<{ card: DeviceCard, target?: boolean }>()
const emit = defineEmits<{ forget: [card: DeviceCard], pair: [card: DeviceCard], dismissTarget: [] }>()
const canPair = computed(() => props.card.online && !props.card.paired && !props.card.blocked)
const platformIcon = computed(() => /android|ios|ipad|phone/i.test(props.card.platform)
  ? 'i-carbon-mobile'
  : 'i-carbon-laptop')
const detailsOpen = ref(false)
const detailsButton = ref<HTMLButtonElement>()
const { visible: detailsVisible, close: closeDetails, finishClose: finishDetailsClose } = useAnimatedDialog(20, releaseDetails, { requested: detailsOpen })

watch(() => props.target, (target, previous) => {
  if (target)
    detailsOpen.value = true
  else if (previous)
    closeDetails()
}, { immediate: true })

async function releaseDetails(): Promise<void> {
  detailsOpen.value = false
  if (props.target)
    emit('dismissTarget')
  await nextTick()
  detailsButton.value?.focus()
}
</script>
