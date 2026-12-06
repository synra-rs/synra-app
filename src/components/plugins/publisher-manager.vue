<template>
  <AppDialog :open="visible" :width="600" :title="messages.plugins.publishers.title" @cancel="close" @closed="finishClose">
    <div class="stack gap-4">
      <p class="text-base text-ink-dim m-0">
        {{ messages.plugins.publishers.detail }}
      </p>
      <ErrorNotice v-if="model.error" :code="model.error.code" :actions="model.error.actions" @retry="model.read" />
      <p v-if="!model.list.length" class="text-base text-ink-dim m-0">
        {{ messages.plugins.publishers.empty }}
      </p>
      <div v-for="publisher in model.list" :key="publisher.publisherId" class="pb-3 border-b border-line stack gap-2 min-w-0">
        <div class="row-between gap-2">
          <span class="text-base break-all">{{ publisher.publisherId }}</span><span class="text-sm text-ink-dim">{{ messages.plugins.publishers.trustStates[publisher.trust as keyof typeof messages.plugins.publishers.trustStates] ?? publisher.trust }}</span>
        </div>
        <code class="text-sm text-ink-dim select-text break-all">{{ publisher.fingerprint }}</code>
        <div class="row gap-2">
          <button v-if="publisher.trust !== 'trusted'" type="button" class="synra-button" :aria-busy="model.deciding === publisher.publisherId" :disabled="(!!model.deciding) || (model.deciding === publisher.publisherId)" @click="model.decide(publisher.publisherId, publisher.fingerprint, 'trusted')">
            {{ messages.plugins.publishers.trust }}
          </button>
          <button v-if="publisher.trust !== 'revoked'" type="button" class="synra-button" :aria-busy="model.deciding === publisher.publisherId" :disabled="(!!model.deciding) || (model.deciding === publisher.publisherId)" @click="model.decide(publisher.publisherId, publisher.fingerprint, 'revoked')">
            {{ messages.plugins.publishers.revoke }}
          </button>
        </div>
        <ErrorNotice v-if="model.errors[publisher.publisherId]" :code="model.errors[publisher.publisherId]!.code" :actions="model.errors[publisher.publisherId]!.actions" />
      </div>
    </div>
  </AppDialog>
</template>

<script setup lang="ts">
import type { Publishers } from '../../features/plugins/publishers'
import { useAnimatedDialog } from '../../composables/use-animated-dialog'
import { messages } from '../../messages'
import AppDialog from '../AppDialog.vue'
import ErrorNotice from '../ErrorNotice.vue'

defineProps<{ model: Publishers }>()
const emit = defineEmits<{ close: [] }>()
const { visible, close, finishClose } = useAnimatedDialog(30, () => emit('close'))
</script>
