<template>
  <article class="py-3 border-b border-line min-w-0">
    <div class="row-between gap-2 min-w-0">
      <div class="stack flex-1 gap-1 min-w-0">
        <h3 class="text-base font-medium m-0 truncate" :title="card.displayName">
          {{ card.displayName }}
        </h3>
        <div class="text-sm text-ink-dim row flex-wrap gap-x-2 gap-y-1">
          <span>{{ card.platform }}</span>
          <span>{{ card.online ? messages.devices.online : messages.devices.offline }}</span>
          <ATag v-if="card.blocked" class="m-0" color="warning">
            {{ messages.devices.blocked }}
          </ATag>
        </div>
      </div>
      <div class="row shrink-0 gap-2 justify-end">
        <AButton v-if="card.online && !card.paired && !card.blocked" size="small" type="primary" class="touch-row-action" :aria-label="messages.devices.pairingWith(card.displayName)" @click="emit('pair', card)">
          {{ messages.devices.pairing }}
        </AButton>
        <AButton ref="detailsButton" size="small" type="text" class="touch-row-action" :aria-label="messages.devices.detailsFor(card.displayName)" aria-haspopup="dialog" @click="detailsOpen = true">
          {{ messages.devices.details }}
        </AButton>
      </div>
    </div>
    <AppDialog v-if="detailsOpen" :open="detailsVisible" :title="messages.devices.detailsFor(card.displayName)" :width="480" drawer @cancel="closeDetails" @closed="finishDetailsClose">
      <dl class="text-base m-0 gap-x-4 gap-y-2 grid grid-cols-[auto_minmax(0,1fr)]">
        <dt class="text-ink-dim">
          {{ messages.devices.name }}
        </dt>
        <dd class="m-0 min-w-0 break-words">
          {{ card.displayName }}
        </dd>
        <dt class="text-ink-dim">
          {{ messages.devices.deviceId }}
        </dt>
        <dd class="font-mono m-0 break-all">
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
        <AButton danger @click="emit('forget', card)">
          {{ card.blocked ? messages.devices.unblock : messages.devices.forget }}
        </AButton>
      </template>
    </AppDialog>
  </article>
</template>

<script setup lang="ts">
import type { DeviceCard } from '@synra/protocol'
import { Button as AButton, Tag as ATag } from 'ant-design-vue'
import { nextTick, ref, watch } from 'vue'
import { useAnimatedDialog } from '../../composables/use-animated-dialog'
import { messages } from '../../messages'
import { formatDateTime } from '../../utils/locale-format'
import AppDialog from '../AppDialog.vue'

const props = defineProps<{ card: DeviceCard, target?: boolean }>()
const emit = defineEmits<{ forget: [card: DeviceCard], pair: [card: DeviceCard], dismissTarget: [] }>()
const detailsOpen = ref(false)
const detailsButton = ref<InstanceType<typeof AButton>>()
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
  detailsButton.value?.$el.focus()
}
</script>
