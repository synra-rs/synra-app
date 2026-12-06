<template>
  <section class="stack gap-4" :aria-label="messages.plugins.workflow.permissions">
    <p v-if="!capabilities.length" class="synra-empty m-0">
      {{ messages.plugins.preview.none }}
    </p>
    <ul v-else class="synra-list m-0 px-3 py-0 list-none border border-line rounded-surface bg-surface">
      <li v-for="capability in capabilities" :key="capability" class="synra-row row-between flex-wrap gap-2 items-start">
        <span class="stack gap-1 min-w-0">
          <span class="text-base">{{ capabilityPurpose(capability) }}</span>
          <code class="text-sm text-ink-dim select-text break-all">{{ capability }}</code>
        </span>
        <span v-if="plugin.granted.includes(capability)" data-tone="success" class="synra-pill">
          <span class="i-carbon-checkmark" aria-hidden="true" />
          {{ messages.plugins.workflow.allowed }}
        </span>
        <span v-else class="synra-pill">{{ messages.plugins.workflow.denied }}</span>
      </li>
    </ul>
  </section>
</template>

<script setup lang="ts">
import type { PluginSnapshot } from '@synra/protocol'
import { computed } from 'vue'
import { capabilityPurpose } from '../../features/plugins/capabilities'
import { messages } from '../../messages'

const props = defineProps<{ plugin: PluginSnapshot }>()
const capabilities = computed(() => [
  ...new Set(props.plugin.requested ?? [])
])
</script>
