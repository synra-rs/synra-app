<template>
  <section v-if="items.length" class="stack gap-2 min-w-0">
    <h2 class="text-base font-medium m-0">
      {{ title }}
    </h2>
    <AList size="small" class="px-3 border border-line rounded-surface bg-surface sm:px-4">
      <AList.Item v-for="intent in items" :key="intent.intentId" :style="{ paddingInline: 0 }">
        <div class="stack gap-2 min-w-0 w-full">
          <div class="row-between gap-2 min-w-0">
            <div class="stack gap-1 min-w-0">
              <span v-if="intent.pluginId" class="text-base font-medium break-words" :title="intent.pluginId">{{ model.pluginTitle(intent.pluginId) }}</span>
              <div class="row flex-wrap gap-x-2 gap-y-1">
                <ATag class="m-0" :color="model.intentStateColor(intent.state)">
                  {{ model.intentStateLabel(intent.state) }}
                </ATag>
                <time v-if="intent.startedAtMs > 0" class="text-sm text-ink-dim" :datetime="new Date(intent.startedAtMs).toISOString()">
                  {{ messages.home.received.startedAt }} {{ formatDateTime(intent.startedAtMs) }}
                </time>
              </div>
            </div>
            <TaskDetailsButton v-if="intent.traceId || intent.pluginId || intent.startedAtMs !== undefined" :intent="intent" />
          </div>
          <p v-if="intent.retry" class="text-sm text-ink-dim m-0">
            {{ model.retryLabel(intent.retry) }}
          </p>
          <div v-for="candidate in intent.candidates" :key="candidate.deviceId" class="row-between gap-2">
            <span class="text-sm min-w-0 truncate">
              {{ candidate.title }} · {{ model.deviceName(candidate.deviceId) }}
              <span class="text-ink-dim font-mono" :title="candidate.deviceId">{{ candidate.deviceId }}</span>
              <span v-if="!candidate.online" class="text-ink-dim"> · {{ messages.home.received.offline }}</span>
            </span>
            <AButton size="small" :disabled="!candidate.online" :loading="model.deciding.value === intent.intentId" @click="model.accept(intent, candidate)">
              {{ messages.home.received.accept }}
            </AButton>
          </div>
          <div v-if="model.canDecline(intent)" class="row gap-2">
            <AButton size="small" danger :loading="model.deciding.value === intent.intentId" @click="model.decline(intent)">
              {{ messages.home.received.decline }}
            </AButton>
          </div>
          <p v-if="intent.error" class="text-sm m-0">
            <span class="text-error">{{ model.intentError(intent) }}</span>
          </p>
        </div>
      </AList.Item>
    </AList>
  </section>
</template>

<script setup lang="ts">
import type { IntentSnapshot } from '@synra/protocol'
import type { useHomePage } from '../../composables/use-home-page'
import { Button as AButton, List as AList, Tag as ATag } from 'ant-design-vue'
import { messages } from '../../messages'
import { formatDateTime } from '../../utils/locale-format'
import TaskDetailsButton from './TaskDetailsButton.vue'

defineProps<{
  items: readonly IntentSnapshot[]
  title: string
  model: Pick<ReturnType<typeof useHomePage>, 'accept' | 'canDecline' | 'deciding' | 'decline' | 'deviceName' | 'intentError' | 'intentStateColor' | 'intentStateLabel' | 'pluginTitle' | 'retryLabel'>
}>()
</script>
