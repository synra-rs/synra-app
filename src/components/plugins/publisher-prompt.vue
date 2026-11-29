<template>
  <div class="p-3 border border-line rounded-control stack gap-2">
    <p class="text-base m-0">
      {{ messages.plugins.publisherPrompt.title }}
    </p>
    <p class="text-sm text-ink-dim font-mono m-0 break-all">
      {{ publisher.id }} · {{ publisher.fingerprint }}
    </p>
    <div class="row flex-wrap gap-2">
      <AButton size="small" :disabled="busy" @click="emit('decide', 'trusted')">
        {{ messages.plugins.publisherPrompt.trust }}
      </AButton>
      <AButton size="small" :disabled="busy" @click="emit('decide', 'revoked')">
        {{ messages.plugins.publisherPrompt.revoke }}
      </AButton>
      <AButton type="text" size="small" @click="emit('dismiss')">
        {{ messages.plugins.publisherPrompt.later }}
      </AButton>
    </div>
    <ErrorNotice v-if="error" :code="error.code" :actions="error.actions" />
  </div>
</template>

<script setup lang="ts">
import type { Failure } from '../../features/plugins/actions'
import { Button as AButton } from 'ant-design-vue'
import { messages } from '../../messages'
import ErrorNotice from '../ErrorNotice.vue'

defineProps<{ publisher: { id: string, fingerprint: string }, busy: boolean, error?: Failure | undefined }>()
const emit = defineEmits<{ decide: [trust: 'trusted' | 'revoked'], dismiss: [] }>()
</script>
