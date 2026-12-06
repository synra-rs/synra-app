<template>
  <AppDialog v-if="request" :open="visible" :title="messages.input.title" :closable="false" :mask-closable="false" :keyboard="false" :width="420" @closed="releaseRequest">
    <div class="stack gap-4">
      <p class="text-base m-0">
        {{ messages.input.request(request.displayName) }}
      </p>
      <p class="text-sm text-ink-dim m-0">
        {{ messages.input.help }}
      </p>
      <p class="text-sm text-ink-dim m-0 break-all">
        {{ messages.input.plugin }} · {{ request.pluginId }}
      </p>
      <ErrorNotice v-if="input.error" :code="input.error.code" :params="input.error.params" />
      <div class="synra-actions justify-end">
        <button type="button" class="synra-button" :disabled="input.busy" @click="input.decide(false)">
          {{ messages.input.refuse }}
        </button>
        <button type="button" data-variant="primary" class="synra-button" :aria-busy="input.busy" :disabled="input.busy" @click="input.decide(true)">
          {{ messages.input.allow }}
        </button>
      </div>
    </div>
  </AppDialog>
  <aside v-if="session?.phase === 'active' || session?.phase === 'starting'" role="status" :aria-label="messages.input.indicator" class="p-3 border border-line rounded-surface bg-raised shadow-lg bottom-20 left-4 right-4 fixed z-90 md:max-w-md md:bottom-4 md:left-auto">
    <div class="row flex-wrap gap-3 justify-between">
      <span class="text-sm">{{ session.phase === 'active' ? messages.input.active(session.displayName) : messages.input.starting }}</span>
      <button type="button" data-variant="danger" class="synra-button" :aria-busy="input.busy" :disabled="input.busy" @click="input.stop">
        {{ messages.input.stop }}
      </button>
    </div>
    <ErrorNotice v-if="input.error" :code="input.error.code" :params="input.error.params" />
  </aside>
</template>

<script setup lang="ts">
import { computed, shallowRef, watch } from 'vue'
import { messages } from '../messages'
import { useDialogVisibility } from '../stores/dialogs'
import { useInputStore } from '../stores/input'
import AppDialog from './AppDialog.vue'
import ErrorNotice from './ErrorNotice.vue'

const input = useInputStore()
const session = computed(() => input.snapshot.session)
const pending = computed(() => session.value?.phase === 'pending')
const request = shallowRef<typeof session.value>()
const visible = useDialogVisibility(pending, 97)
watch(session, (value) => {
  if (value?.phase === 'pending')
    request.value = value
}, { immediate: true })

function releaseRequest(): void {
  if (!pending.value)
    request.value = undefined
}
</script>
