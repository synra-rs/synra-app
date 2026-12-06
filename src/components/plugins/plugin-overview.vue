<template>
  <div class="stack gap-4">
    <p v-if="plugin.description" class="text-base m-0">
      {{ plugin.description }}
    </p>
    <dl class="synra-list synra-list--inset text-sm border border-line rounded-surface bg-surface gap-x-4 gap-y-3 grid-cols-[minmax(4rem,1fr)_minmax(0,2fr)]">
      <dt class="text-ink-dim">
        {{ messages.plugins.pluginId }}
      </dt>
      <dd class="font-mono m-0 break-all">
        {{ plugin.pluginId }}
      </dd>
      <dt class="text-ink-dim">
        {{ messages.plugins.version }}
      </dt>
      <dd class="font-mono m-0">
        {{ plugin.version }}
      </dd>
      <dt class="text-ink-dim">
        {{ messages.plugins.publisher }}
      </dt>
      <dd class="m-0 break-all">
        {{ plugin.publisher }}
      </dd>
    </dl>
    <div v-if="plugin.stateReason || (plugin.health && plugin.health.health !== 'good')" class="synra-feedback stack gap-2" data-tone="warning">
      <p v-if="plugin.stateReason" class="text-base m-0">
        {{ plugin.stateReason }}
      </p>
      <p v-if="plugin.health && plugin.health.health !== 'good'" class="text-sm m-0">
        {{ messages.plugins.healthLabel(plugin.health.health) }}
      </p>
    </div>
    <div v-if="plugin.update" class="synra-feedback stack gap-2" :data-tone="plugin.update.needsNewConsent ? 'warning' : 'neutral'">
      <p class="text-base m-0">
        {{ messages.plugins.updateFound.replace('{version}', plugin.update.version) }}
      </p>
      <p class="text-sm text-ink-dim m-0">
        {{ plugin.update.needsNewConsent ? messages.plugins.updateNeedsConsent : messages.plugins.updateNoNewPermissions }}
      </p>
      <code v-for="capability in plugin.update.addedCapabilities" :key="capability" class="text-sm break-all">{{ capability }}</code>
    </div>
    <p v-if="plugin.updateCheckedAtMs !== undefined" class="text-sm text-ink-dim m-0">
      {{ messages.plugins.lastChecked.replace('{time}', formatDateTime(plugin.updateCheckedAtMs)) }}
    </p>
    <DetailsButton v-if="quotas.length" :title="messages.plugins.allLimits" :priority="25">
      <dl class="m-0 pt-2 gap-2 grid grid-cols-[auto_minmax(0,1fr)]">
        <template v-for="row in quotas" :key="row.label">
          <dt>{{ row.label }}</dt><dd class="m-0">
            {{ row.value }}
          </dd>
        </template>
      </dl>
    </DetailsButton>
  </div>
</template>

<script setup lang="ts">
import type { PluginSnapshot } from '@synra/protocol'
import { computed } from 'vue'
import { quotaRows } from '../../features/plugins/quota'
import { messages } from '../../messages'
import { formatDateTime } from '../../utils/locale-format'
import DetailsButton from '../DetailsButton.vue'

const props = defineProps<{ plugin: PluginSnapshot }>()
const quotas = computed(() => quotaRows(props.plugin.health))
</script>
