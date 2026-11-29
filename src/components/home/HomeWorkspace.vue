<template>
  <section v-if="nextStep || favoritePlugins.length" class="stack gap-4 min-w-0">
    <div v-if="nextStep" class="p-3 border border-line rounded-surface bg-surface row-between flex-wrap gap-3 min-w-0 sm:p-4" data-testid="workspace-next-step">
      <div class="stack gap-1 min-w-0">
        <h2 class="text-base font-semibold m-0">
          {{ nextStep.title }}
        </h2>
        <p class="text-sm text-ink-dim m-0">
          {{ nextStep.help }}
        </p>
      </div>
      <RouterLink v-slot="{ href, navigate }" :to="nextStep.to" custom>
        <AButton type="primary" class="touch-row-action" :href="href" @click="navigate">
          {{ nextStep.action }}
        </AButton>
      </RouterLink>
    </div>
    <div v-if="favoritePlugins.length" class="stack gap-2 min-w-0" data-testid="favorite-plugins">
      <h2 class="text-base font-medium m-0">
        {{ messages.home.workspace.favorites }}
      </h2>
      <ul class="m-0 p-0 list-none border border-line rounded-surface bg-surface divide-line divide-y">
        <li v-for="plugin in favoritePlugins" :key="plugin.pluginId" class="px-3 py-2 stack gap-2 min-w-0 sm:px-4">
          <div class="row-between gap-2 min-w-0">
            <div class="stack gap-0.5 min-w-0">
              <span class="text-base font-medium break-words">{{ plugin.title }}</span>
              <span v-if="!canOpenPlugin(plugin)" class="text-sm text-ink-dim">{{ messages.plugins.states[plugin.state as keyof typeof messages.plugins.states] ?? plugin.state }}</span>
            </div>
            <div class="row shrink-0 gap-1">
              <AButton v-if="canOpenPlugin(plugin)" class="touch-row-action" size="small" :aria-label="messages.plugins.openLabel(plugin.title)" :loading="library.operations.busy.has(plugin.pluginId)" @click="library.open(plugin)">
                {{ messages.plugins.openAction }}
              </AButton>
              <RouterLink v-else v-slot="{ href, navigate }" :to="{ path: '/plugins', query: { plugin: plugin.pluginId } }" custom>
                <AButton class="touch-row-action" size="small" :href="href" @click="navigate">
                  {{ messages.plugins.workflow.details }}
                </AButton>
              </RouterLink>
              <AButton type="text" class="synra-icon-button touch-row-action" :aria-label="messages.home.workspace.unfavorite(plugin.title)" @click="favorites.toggle(plugin.pluginId)">
                <span class="i-carbon-star-filled" aria-hidden="true" />
              </AButton>
            </div>
          </div>
          <ErrorNotice v-if="library.errors[plugin.pluginId]" :code="library.errors[plugin.pluginId]!.code" :detail="library.errors[plugin.pluginId]!.detail" />
        </li>
      </ul>
    </div>
  </section>
</template>

<script setup lang="ts">
import { Button as AButton } from 'ant-design-vue'
import { computed, watch } from 'vue'
import { RouterLink } from 'vue-router'
import { canOpenPlugin } from '../../features/plugins/availability'
import { usePluginLibrary } from '../../features/plugins/library'
import { messages } from '../../messages'
import { useDevicesStore } from '../../stores/devices'
import { useFavoritePluginsStore } from '../../stores/favorite-plugins'
import { usePluginsStore } from '../../stores/plugins'
import ErrorNotice from '../ErrorNotice.vue'

const devices = useDevicesStore()
const plugins = usePluginsStore()
const favorites = useFavoritePluginsStore()
const library = usePluginLibrary()
const favoritePlugins = computed(() => favorites.ids.flatMap((id) => {
  const plugin = plugins.plugin(id)
  return plugin?.hasUi
    ? [plugin]
    : []
}))

const nextStep = computed(() => {
  const words = messages.home.workspace
  if (devices.hasSnapshot && !devices.paired.length)
    return { ...words.pair, to: '/devices' }
  if (plugins.hasSnapshot && !plugins.plugins.length)
    return { ...words.install, to: '/plugins' }
  if (devices.paired.length && !devices.online.length)
    return { ...words.offline, to: '/devices' }
  if (plugins.plugins.length && plugins.plugins.every(plugin => plugin.state === 'disabled' || plugin.state === 'awaiting_consent'))
    return { ...words.finish, to: '/plugins' }
  return undefined
})

const needsPluginSnapshot = computed(() => !plugins.hasSnapshot && (favorites.ids.length > 0 || devices.paired.length > 0))
watch(needsPluginSnapshot, (needed) => {
  if (needed)
    void library.load()
}, { immediate: true })
</script>
