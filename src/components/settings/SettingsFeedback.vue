<template>
  <div v-if="error || saved || checkRequired" class="stack gap-2 min-w-0" aria-live="polite">
    <ErrorNotice v-if="error" :code="error.code" :params="error.params" :detail="registryDetail(registryProblem(error.details))" :actions="error.actions?.filter(action => action.kind !== 'retry')" />
    <span v-else-if="saved" class="text-sm text-ink-dim row gap-1" role="status">
      <span class="i-carbon-checkmark" aria-hidden="true" />
      {{ messages.settings.edit.saved }}
    </span>
    <template v-if="checkRequired">
      <span class="text-sm text-ink-dim">{{ messages.settings.edit.checkDetail }}</span>
      <button type="button" class="synra-button self-start" :aria-busy="busy" :disabled="busy" @click="emit('check')">
        {{ messages.settings.edit.check }}
      </button>
    </template>
  </div>
</template>

<script setup lang="ts">
import type { IpcError } from '@synra/protocol'
import { registryDetail, registryProblem } from '../../features/plugins/registry-problem'
import { messages } from '../../messages'
import ErrorNotice from '../ErrorNotice.vue'

defineProps<{ error?: IpcError | undefined, saved?: boolean | undefined, checkRequired?: boolean | undefined, busy?: boolean | undefined }>()
const emit = defineEmits<{ check: [] }>()
</script>
