<style scoped>
.home-transfer-actions {
  justify-content: flex-end;
}

@media (max-width: 39.99rem) {
  .home-transfer-row {
    display: grid;
    gap: 0.5rem;
  }

  .home-transfer-actions {
    justify-content: flex-start;
  }
}
</style>

<template>
  <section class="mx-auto pb-4 stack gap-5 max-w-3xl min-w-0" data-page-width="reading">
    <PageHeader :title="messages.home.title" show-search />
    <ErrorNotice v-if="error" :code="error.code" :params="error.params" :actions="error.actions" @retry="load" />
    <ASpin v-if="!loaded && !hasActivity" class="self-center" />
    <AEmpty v-else-if="!hasActivity && !error" :description="messages.home.empty" />
    <section v-if="transfers.length" class="stack gap-2 min-w-0">
      <h2 class="text-base font-medium m-0">
        {{ messages.home.inFlight.title }}
      </h2>
      <AList size="small" class="px-3 border border-line rounded-surface bg-surface sm:px-4">
        <AList.Item v-for="transfer in transfers" :key="transfer.transferId" :style="{ paddingInline: 0 }">
          <div class="stack gap-2 min-w-0 w-full">
            <div class="home-transfer-row row-between gap-3">
              <div class="stack gap-0.5 min-w-0">
                <span class="text-base truncate">{{ transfer.peerName }}</span>
                <span v-if="transfer.fileName" class="text-sm text-ink-dim truncate">{{ transfer.fileName }}</span>
              </div>
              <div class="home-transfer-actions row flex-wrap gap-2">
                <ATag class="m-0">
                  {{ directionOf(transfer) }}
                </ATag>
                <ATag class="m-0">
                  {{ stateLabel(transfer) }}
                </ATag>
                <APopconfirm
                  v-if="askBeforeCancel"
                  :title="messages.home.inFlight.confirm"
                  :ok-text="messages.home.inFlight.abandon"
                  :cancel-text="messages.home.inFlight.keep"

                  @confirm="cancelTransfer(transfer)"
                >
                  <AButton size="small" :loading="cancelling === transfer.transferId">
                    {{ messages.home.inFlight.cancel }}
                  </AButton>
                </APopconfirm>
                <AButton
                  v-else
                  size="small"
                  :loading="cancelling === transfer.transferId"
                  @click="cancelTransfer(transfer)"
                >
                  {{ messages.home.inFlight.cancel }}
                </AButton>
              </div>
            </div>
            <div class="row gap-3">
              <AProgress
                class="flex-1"
                :percent="percentOf(transfer)"
                role="progressbar"
                :aria-valuenow="percentOf(transfer)"
                aria-valuemin="0"
                aria-valuemax="100"
                :aria-valuetext="progressLabel(transfer)"
                size="small"
              />
              <span class="text-sm text-ink-dim">{{ progressLabel(transfer) }}</span>
            </div>
          </div>
        </AList.Item>
      </AList>
    </section>
    <section v-if="intents.length" class="stack gap-2 min-w-0">
      <h2 class="text-base font-medium m-0">
        {{ messages.home.received.title }}
      </h2>
      <AList size="small" class="px-3 border border-line rounded-surface bg-surface sm:px-4">
        <AList.Item v-for="intent in intents" :key="intent.intentId" :style="{ paddingInline: 0 }">
          <div class="stack gap-2 min-w-0 w-full">
            <div class="row-between gap-2 min-w-0">
              <div class="row flex-wrap gap-2 min-w-0">
                <ATag class="m-0" :color="intentStateColor(intent.state)">
                  {{ intentStateLabel(intent.state) }}
                </ATag>
                <span v-if="intent.pluginId" class="text-sm text-ink-dim font-mono min-w-0 truncate" :title="intent.pluginId">{{ intent.pluginId }}</span>
              </div>
              <TaskDetailsButton v-if="intent.traceId || intent.startedAtMs !== undefined" :intent="intent" />
            </div>
            <p v-if="intent.retry" class="text-sm text-ink-dim m-0">
              {{ retryLabel(intent.retry) }}
            </p>
            <div v-for="candidate in intent.candidates" :key="candidate.deviceId" class="row-between gap-2">
              <span class="text-sm min-w-0 truncate">
                {{ candidate.title }} · {{ deviceName(candidate.deviceId) }}
                <span class="text-ink-dim font-mono" :title="candidate.deviceId">{{ candidate.deviceId }}</span>
                <span v-if="!candidate.online" class="text-ink-dim"> · {{ messages.home.received.offline }}</span>
              </span>
              <AButton
                size="small"
                :disabled="!candidate.online"
                :loading="deciding === intent.intentId"
                @click="accept(intent, candidate)"
              >
                {{ messages.home.received.accept }}
              </AButton>
            </div>
            <div v-if="canDecline(intent)" class="row gap-2">
              <AButton
                size="small"
                danger
                :loading="deciding === intent.intentId"
                @click="decline(intent)"
              >
                {{ messages.home.received.decline }}
              </AButton>
            </div>
            <p v-if="intent.error" class="text-sm m-0">
              <span class="text-error">{{ intentError(intent) }}</span>
            </p>
          </div>
        </AList.Item>
      </AList>
    </section>
    <section v-if="received.length" class="stack gap-2 min-w-0">
      <h2 class="text-base font-medium m-0">
        {{ messages.home.receivedFiles.title }}
      </h2>
      <AList size="small" class="px-3 border border-line rounded-surface bg-surface sm:px-4">
        <AList.Item v-for="file in received" :key="file.path" :style="{ paddingInline: 0 }">
          <div class="row-between gap-3 min-w-0 w-full">
            <div class="stack gap-0.5 min-w-0">
              <span class="text-base truncate" :title="file.fileName">{{ file.fileName }}</span>
              <span class="text-sm text-ink-dim font-mono break-all" :title="file.path">{{ file.path }}</span>
              <span class="text-sm text-ink-dim" :title="formatDateTime(file.receivedAtMs)">
                {{ messages.home.receivedFiles.receivedAt }} {{ formatDateTime(file.receivedAtMs) }}
              </span>
            </div>
            <span class="text-sm text-ink-dim shrink-0">{{ formatBytes(file.bytes) }}</span>
          </div>
        </AList.Item>
      </AList>
    </section>
  </section>
</template>

<script setup lang="ts">
import { Button as AButton, Empty as AEmpty, List as AList, Popconfirm as APopconfirm, Progress as AProgress, Spin as ASpin, Tag as ATag } from 'ant-design-vue'
import ErrorNotice from '../components/ErrorNotice.vue'
import TaskDetailsButton from '../components/home/TaskDetailsButton.vue'
import PageHeader from '../components/PageHeader.vue'
import { useHomePage } from '../composables/use-home-page'
import { messages } from '../messages'
import { formatBytes } from '../utils/format'
import { formatDateTime } from '../utils/locale-format'

const { askBeforeCancel, error, loaded, hasActivity, received, cancelling, percentOf, progressLabel, directionOf, stateLabel, cancelTransfer, load, deciding, accept, decline, canDecline, deviceName, intentStateLabel, intentStateColor, retryLabel, intentError, intents, transfers } = useHomePage()
</script>
