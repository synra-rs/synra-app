<style scoped>
.plugin-row {
  display: grid;
  grid-template-columns: minmax(0,1fr);
  align-items: stretch;
  padding-inline: 0.875rem;
}

.plugin-row-main {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: center;
  gap: 0.5rem 0.75rem;
}

.plugin-link {
  display: flex;
  align-items: center;
  min-inline-size: 0;
  min-block-size: 2.75rem;
  gap: 0.75rem;
  border-radius: var(--synra-radius-control);
  padding: 0.25rem;
  margin-inline-start: -0.25rem;
  color: inherit;
  font: inherit;
  text-align: start;
  cursor: pointer;
}

.plugin-link:hover {
  background: var(--synra-raised, var(--synra-screen));
}

.plugin-icon {
  display: grid;
  flex-shrink: 0;
  place-items: center;
  inline-size: 2.5rem;
  block-size: 2.5rem;
  border-radius: var(--synra-radius-control);
  background: var(--synra-raised, var(--synra-screen));
  color: var(--synra-primary-ink);
  font-size: 1.25rem;
}

.plugin-status {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 0.25rem 0.5rem;
}

@media (max-width: 42rem) {
  .plugin-row-main {
    grid-template-columns: minmax(0, 1fr);
  }

  .plugin-row-actions {
    padding-inline-start: 3.25rem;
  }
}
</style>

<template>
  <li class="plugin-row synra-row" :data-plugin="plugin.pluginId">
    <div class="plugin-row-main">
      <button type="button" class="plugin-link border-0 bg-transparent" aria-haspopup="dialog" @click="$emit('details')">
        <span class="plugin-icon" aria-hidden="true">
          <span :class="plugin.hasUi ? 'i-carbon-application' : 'i-carbon-cube'" />
        </span>
        <span class="stack gap-1 min-w-0">
          <span class="text-base font-semibold block break-words">{{ plugin.title }}</span>
          <span class="plugin-status">
            <span class="synra-pill" :data-tone="stateTone">{{ messages.plugins.states[plugin.state as keyof typeof messages.plugins.states] ?? plugin.state }}</span>
            <span v-if="summary" class="text-sm text-ink-dim break-words">{{ summary }}</span>
          </span>
        </span>
      </button>
      <div class="plugin-row-actions row flex-wrap gap-2 justify-end">
        <button v-if="awaitingConsent" type="button" class="synra-button" :disabled="busy" @click="$emit('details', 'permissions')">
          {{ messages.plugins.workflow.installConsentTitle }}
        </button>
        <button v-else-if="plugin.state === 'faulted'" type="button" class="synra-button" :disabled="busy" @click="library.retry(plugin)">
          {{ messages.plugins.retry }}
        </button>
        <button v-else-if="canOpen" type="button" class="synra-button" :disabled="busy" :aria-label="messages.plugins.openLabel(plugin.title)" @click="library.open(plugin)">
          {{ messages.plugins.openAction }}
        </button>
        <span v-if="!awaitingConsent && plugin.state !== 'faulted'" class="inline-flex">
          <PluginEnableSwitch :plugin="plugin" :library="library" />
        </span>
        <PluginActionMenu compact :plugin="plugin" :disabled="busy" @action="action => $emit('action', action)" />
      </div>
    </div>
    <p v-if="plugin.update && !plugin.localSource" class="text-sm text-primary-ink m-0">
      {{ plugin.update.needsNewConsent ? messages.plugins.updateNeedsConsent : messages.plugins.updateAvailable }}
    </p>
    <p v-if="attention" class="text-sm text-warn m-0">
      {{ messages.plugins.publishers.untrusted }}
    </p>
    <ErrorNotice v-if="library.errors[plugin.pluginId]" :code="library.errors[plugin.pluginId]!.code" :detail="library.errors[plugin.pluginId]!.detail" :actions="library.errors[plugin.pluginId]!.actions" />
  </li>
</template>

<script setup lang="ts">
import type { PluginSnapshot } from '@synra/protocol'
import type { PluginLibrary } from '../../features/plugins/library'
import type { PluginMenuAction } from '../../features/plugins/menu'
import { computed } from 'vue'
import ErrorNotice from '../../components/ErrorNotice.vue'
import { canOpenPlugin } from '../../features/plugins/availability'
import { messages } from '../../messages'
import PluginActionMenu from './plugin-action-menu.vue'
import PluginEnableSwitch from './plugin-enable-switch.vue'

const props = defineProps<{ plugin: PluginSnapshot, library: PluginLibrary, attention?: boolean }>()
defineEmits<{ details: [tab?: 'permissions'], action: [action: PluginMenuAction] }>()
const busy = computed(() => props.library.operations.busy.has(props.plugin.pluginId))
const awaitingConsent = computed(() => props.plugin.state === 'awaiting_consent')
const canOpen = computed(() => canOpenPlugin(props.plugin))
const stateTone = computed(() => {
  switch (props.plugin.state) {
    case 'active': return 'success'
    case 'faulted': return 'error'
    case 'awaiting_consent': return 'warning'
    default: return 'neutral'
  }
})
const summary = computed(() => props.plugin.stateReason || (props.plugin.health && props.plugin.health.health !== 'good'
  ? messages.plugins.healthLabel(props.plugin.health.health)
  : props.plugin.description))
</script>
