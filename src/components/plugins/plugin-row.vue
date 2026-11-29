<template>
  <article class="px-3 py-2 stack gap-1 min-w-0 sm:px-4" :data-plugin="plugin.pluginId">
    <div class="row-between gap-2 min-w-0" :class="{ 'flex-wrap sm:flex-nowrap': showPrimaryAction }">
      <button type="button" class="synra-choice text-ink p-0 text-start focusable border-0 rounded-control bg-transparent flex-1 min-h-11 min-w-0" :class="{ 'basis-full sm:basis-0': showPrimaryAction }" aria-haspopup="dialog" @click="$emit('details')">
        <span class="text-base font-medium block break-words">{{ plugin.title }}</span>
        <span class="text-sm text-ink-dim block truncate">{{ messages.plugins.states[plugin.state as keyof typeof messages.plugins.states] ?? plugin.state }}<template v-if="summary"> · {{ summary }}</template></span>
      </button>
      <div class="row shrink-0 gap-2 justify-end" :class="{ 'w-full sm:w-auto': showPrimaryAction }">
        <AButton v-if="awaitingConsent" size="small" class="touch-row-action" :disabled="busy" @click="$emit('details', 'permissions')">
          {{ messages.plugins.workflow.installConsentTitle }}
        </AButton>
        <AButton v-else-if="plugin.state === 'faulted'" size="small" class="touch-row-action" :disabled="busy" @click="library.retry(plugin)">
          {{ messages.plugins.retry }}
        </AButton>
        <AButton v-else-if="canOpen" size="small" class="touch-row-action" :disabled="busy" :aria-label="messages.plugins.openLabel(plugin.title)" @click="library.open(plugin)">
          {{ messages.plugins.openAction }}
        </AButton>
        <span v-if="!awaitingConsent && plugin.state !== 'faulted'" :class="plugin.enabled ? 'hidden sm:inline-flex' : 'inline-flex'">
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
  </article>
</template>

<script setup lang="ts">
import type { PluginSnapshot } from '@synra/protocol'
import type { PluginLibrary } from '../../features/plugins/library'
import type { PluginMenuAction } from '../../features/plugins/menu'
import { Button as AButton } from 'ant-design-vue'
import { computed } from 'vue'
import ErrorNotice from '../../components/ErrorNotice.vue'
import { messages } from '../../messages'
import PluginActionMenu from './plugin-action-menu.vue'
import PluginEnableSwitch from './plugin-enable-switch.vue'

const props = defineProps<{ plugin: PluginSnapshot, library: PluginLibrary, attention?: boolean }>()
defineEmits<{ details: [tab?: 'permissions'], action: [action: PluginMenuAction] }>()
const busy = computed(() => props.library.operations.busy.has(props.plugin.pluginId))
const awaitingConsent = computed(() => props.plugin.state === 'awaiting_consent')
const canOpen = computed(() => props.plugin.hasUi && props.plugin.enabled && !awaitingConsent.value && props.plugin.state !== 'unreadable')
const showPrimaryAction = computed(() => awaitingConsent.value || props.plugin.state === 'faulted' || canOpen.value)
const summary = computed(() => props.plugin.stateReason || (props.plugin.health && props.plugin.health.health !== 'good'
  ? messages.plugins.healthLabel(props.plugin.health.health)
  : props.plugin.description))
</script>
