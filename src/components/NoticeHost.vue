<style scoped>
.notice-host {
  position: fixed;
  z-index: 20;
  inset-block-start: max(0.75rem, env(safe-area-inset-top));
  inset-inline: max(0.75rem, env(safe-area-inset-left)) max(0.75rem, env(safe-area-inset-right));
  display: grid;
  justify-items: end;
  gap: 0.4rem;
  max-height: 40dvh;
  overflow: auto;
  pointer-events: none;
}

.notice-host:empty {
  display: none;
}

.notice-card {
  display: flex;
  align-items: start;
  justify-content: space-between;
  gap: 0.65rem;
  width: min(100%, 26rem);
  pointer-events: auto;
  box-shadow: 0 0.35rem 1.5rem rgb(0 0 0 / 12%);
}
</style>

<template>
  <div v-if="online === false" class="synra-feedback mb-4" data-tone="warning" role="status">
    <strong>{{ messages.app.offline }}</strong>
    <span> {{ messages.app.offlineDetail }}</span>
  </div>
  <Teleport to="body">
    <div class="notice-host" aria-live="polite">
      <div v-if="hint" class="notice-card synra-feedback" role="status">
        {{ hint }}
      </div>
      <article v-for="item in notices.items" :key="item.id" class="notice-card synra-feedback" :data-tone="alertType(item)">
        <div class="stack gap-1 min-w-0">
          <strong>{{ headline(item) }}</strong>
          <span v-if="detail(item)" class="break-words">{{ detail(item) }}</span>
          <button v-if="showAction(item)" type="button" class="synra-button self-start" @click="review(item)">
            {{ messages.notices.review }}
          </button>
        </div>
        <button type="button" class="synra-button self-start" data-variant="quiet" :aria-label="messages.window.close" @click="notices.dismiss(item.id)">
          <span class="i-carbon-close" aria-hidden="true" />
        </button>
      </article>
      <div v-if="notices.dropped > 0" class="notice-card synra-feedback" role="status">
        {{ messages.notices.more(notices.dropped) }}
      </div>
    </div>
  </Teleport>
</template>

<script setup lang="ts">
import type { Notice } from '../stores/notices'
import { useRouter } from 'vue-router'

import { messages } from '../messages'
import { useNoticesStore } from '../stores/notices'

defineProps<{ online?: boolean, hint?: string }>()
const notices = useNoticesStore()
const router = useRouter()

/** A package notice has somewhere to go: the plugin that was installed or updated. */
function showAction(notice: Notice): boolean {
  const message = notice.message
  return message === 'notice.installed'
    || message === 'notice.updated'
    || message === 'notice.alreadyInstalled'
    || message === 'notice.newerInstalled'
    || message === 'notice.updates'
}

/** Opens the plugins page and clears the banner: the next step is on that page. */
function review(notice: Notice): void {
  const pluginId = notice.params.pluginId
  notices.dismiss(notice.id)
  void router.push(typeof pluginId === 'string'
    ? {
        path: '/plugins',
        query: { plugin: pluginId }
      }
    : '/plugins')
}

/** Refusals need a warning style. */
function alertType(notice: Notice): 'warning' | 'success' {
  return notice.message === 'notice.unknownLink' || notice.message === 'notice.invalidPluginVersion'
    ? 'warning'
    : 'success'
}

function headline(value: Notice): string {
  if (value.message === 'notice.received')
    return messages.notices.received(String(value.params.name ?? ''))
  if (value.message === 'notice.installed')
    return messages.notices.installed(String(value.params.pluginId ?? ''), String(value.params.version ?? ''))
  if (value.message === 'notice.updated')
    return messages.notices.updated(String(value.params.pluginId ?? ''), String(value.params.version ?? ''))
  if (value.message === 'notice.alreadyInstalled')
    return messages.notices.alreadyInstalled(String(value.params.pluginId ?? ''), String(value.params.version ?? ''))
  if (value.message === 'notice.newerInstalled') {
    return messages.notices.newerInstalled(
      String(value.params.pluginId ?? ''),
      String(value.params.installed ?? ''),
      String(value.params.offered ?? '')
    )
  }
  if (value.message === 'notice.dropIgnored')
    return messages.notices.dropIgnored
  if (value.message === 'notice.invalidPluginVersion')
    return messages.notices.invalidPluginVersion(String(value.params.pluginId ?? ''))
  if (value.message === 'notice.updates')
    return messages.notices.updates(Number(value.params.count ?? 0))
  if (value.message === 'notice.unknownLink')
    return messages.notices.unknownLink(String(value.params.url ?? ''))
  return messages.notices.generic
}

function detail(value: Notice): string | undefined {
  if (value.message === 'notice.invalidPluginVersion') {
    return typeof value.params.reason === 'string'
      ? value.params.reason
      : undefined
  }
  if (value.message === 'notice.received') {
    const path = value.params.path
    return typeof path === 'string'
      ? messages.notices.savedTo(path)
      : undefined
  }
  // ★ The names, not only the count: "3 updates" makes the user open a page to find out which, and the pass already
  // carries the list. A comma-separated line is the smallest thing that answers the question the headline raises.
  if (value.message === 'notice.updates') {
    const plugins = value.params.plugins
    return Array.isArray(plugins) && plugins.length > 0
      ? plugins.map(String).join(', ')
      : undefined
  }
  // ★ The install report's warnings are sentences from the verifier — "the package is not signed" is the one a user
  // most needs when a file was opened from the desktop. They are shown under the headline rather than dropped.
  if (value.message === 'notice.installed' || value.message === 'notice.updated') {
    const warnings = value.params.warnings
    return Array.isArray(warnings) && warnings.length > 0
      ? warnings.map(String).join(' ')
      : undefined
  }
  return undefined
}
</script>
