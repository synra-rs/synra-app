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
    <AEmpty v-else-if="!hasActivity && !error" :description="messages.home.empty">
      <RouterLink v-if="canFindDevices && router" v-slot="{ href, navigate }" to="/devices" custom>
        <AButton type="primary" :href="href" @click="navigate">
          {{ messages.home.findDevices }}
        </AButton>
      </RouterLink>
    </AEmpty>
    <HomeTaskList :items="taskGroups.attention" :title="messages.home.received.attention" :model="home" />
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
    <HomeTaskList :items="taskGroups.ongoing" :title="messages.home.received.ongoing" :model="home" />
    <HomeTaskList :items="taskGroups.history" :title="messages.home.received.title" :model="home" />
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
import { inject } from 'vue'
import { routerKey, RouterLink } from 'vue-router'
import ErrorNotice from '../components/ErrorNotice.vue'
import HomeTaskList from '../components/home/HomeTaskList.vue'
import PageHeader from '../components/PageHeader.vue'
import { useHomePage } from '../composables/use-home-page'
import { messages } from '../messages'
import { formatBytes } from '../utils/format'
import { formatDateTime } from '../utils/locale-format'

const router = inject(routerKey, null)
const home = useHomePage()
const { askBeforeCancel, error, loaded, hasActivity, canFindDevices, received, cancelling, percentOf, progressLabel, directionOf, stateLabel, cancelTransfer, load, taskGroups, transfers } = home
</script>
