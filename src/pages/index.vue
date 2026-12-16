<style scoped>
.home-page {
  max-width: 53rem;
}
</style>

<template>
  <section class="home-page stack gap-5 min-w-0" data-page-width="reading">
    <PageHeader :title="messages.home.title" />
    <ErrorNotice v-if="error" :code="error.code" :params="error.params" :actions="error.actions" @retry="load" />
    <p v-if="!loaded && !hasActivity" class="text-sm text-ink-dim m-0" role="status">
      {{ messages.home.loading }}
    </p>
    <HomeTaskList :items="taskGroups.attention" :title="messages.home.received.attention" :model="home" />
    <HomeTransfers :model="home" :transfers="transfers" />
    <HomeTaskList :items="taskGroups.ongoing" :title="messages.home.received.ongoing" :model="home" />
    <HomeWorkspace v-if="router" />
    <p v-if="loaded && !hasActivity && !error" class="host-empty">
      {{ messages.home.empty }}
    </p>
    <HomeTaskList :items="taskGroups.history" :title="messages.home.received.title" :model="home" />
    <section v-if="received.length" class="stack gap-2 min-w-0">
      <h2 class="text-base font-semibold m-0">
        {{ messages.home.receivedFiles.title }}
      </h2>
      <ul class="synra-list">
        <li v-for="file in received" :key="file.path" class="synra-row">
          <div class="row-between flex-wrap gap-2 min-w-0 w-full">
            <div class="stack gap-0.5 min-w-0">
              <span class="font-semibold break-words">{{ file.fileName }}</span>
              <span class="text-sm text-ink-dim font-mono break-all" :title="file.path">{{ file.path }}</span>
              <time class="text-sm text-ink-dim" :datetime="new Date(file.receivedAtMs).toISOString()">
                {{ messages.home.receivedFiles.receivedAt }} {{ formatDateTime(file.receivedAtMs) }}
              </time>
            </div>
            <span class="text-sm text-ink-dim shrink-0">{{ formatBytes(file.bytes) }}</span>
          </div>
        </li>
      </ul>
    </section>
  </section>
</template>

<script setup lang="ts">
import { inject } from 'vue'
import { routerKey } from 'vue-router'
import ErrorNotice from '../components/ErrorNotice.vue'
import HomeTaskList from '../components/home/HomeTaskList.vue'
import HomeTransfers from '../components/home/HomeTransfers.vue'
import HomeWorkspace from '../components/home/HomeWorkspace.vue'
import PageHeader from '../components/PageHeader.vue'
import { useHomePage } from '../composables/use-home-page'
import { observeHomeReady } from '../composables/use-home-ready'
import { messages } from '../messages'
import { formatBytes } from '../utils/format'
import { formatDateTime } from '../utils/locale-format'

const router = inject(routerKey, null)
const home = useHomePage()
const { error, loaded, hasActivity, received, load, taskGroups, transfers } = home
observeHomeReady(loaded)
</script>
