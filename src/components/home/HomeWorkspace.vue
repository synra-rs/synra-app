<style scoped>
.workspace-next {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  align-items: center;
  gap: 0.85rem 1rem;
  padding: 1.25rem;
  border: 1px solid var(--synra-line);
  border-radius: var(--synra-radius-surface);
  background: var(--synra-surface);
  background: color-mix(in srgb, var(--synra-primary) 7%, var(--synra-surface));
}

.workspace-next__symbol {
  display: grid;
  place-items: center;
  width: 2.75rem;
  height: 2.75rem;
  border-radius: var(--synra-radius-control);
  background-color: var(--synra-selection);
  color: var(--synra-primary-ink);
  font-size: 1.25rem;
}

.workspace-favorite {
  display: grid;
  gap: 0.5rem;
}

@media (max-width: 36rem) {
  .workspace-next {
    grid-template-columns: auto minmax(0, 1fr);
  }

  .workspace-next__action {
    grid-column: 2;
    justify-self: start;
  }
}
</style>

<template>
  <section v-if="nextStep || favoritePlugins.length || library.error" class="stack gap-4 min-w-0">
    <ErrorNotice v-if="library.error" :code="library.error.code" :detail="library.error.detail" :actions="library.error.actions" @retry="library.load()" />
    <div v-if="nextStep" class="workspace-next" data-testid="workspace-next-step">
      <span class="workspace-next__symbol" :class="nextStep.to === '/devices' ? 'i-carbon-connect' : 'i-carbon-application'" aria-hidden="true" />
      <div class="stack gap-1 min-w-0">
        <h2 class="text-xl font-semibold m-0">
          {{ nextStep.title }}
        </h2>
        <p class="text-sm text-ink-dim m-0">
          {{ nextStep.help }}
        </p>
      </div>
      <RouterLink v-slot="{ href, navigate }" :to="nextStep.to" custom>
        <a data-variant="primary" class="synra-button touch-row-action" :href="href" @click="navigate">
          {{ nextStep.action }}
        </a>
      </RouterLink>
    </div>
    <div v-if="favoritePlugins.length" class="stack gap-2 min-w-0" data-testid="favorite-plugins">
      <h2 class="text-base font-medium m-0">
        {{ messages.home.workspace.favorites }}
      </h2>
      <ul class="synra-list">
        <li v-for="plugin in favoritePlugins" :key="plugin.pluginId" class="synra-row workspace-favorite">
          <div class="row-between gap-2 min-w-0">
            <div class="stack gap-0.5 min-w-0">
              <span class="text-base font-medium break-words">{{ plugin.title }}</span>
              <span v-if="!canOpenPlugin(plugin)" class="text-sm text-ink-dim">{{ messages.plugins.states[plugin.state as keyof typeof messages.plugins.states] ?? plugin.state }}</span>
            </div>
            <div class="row shrink-0 gap-1">
              <button v-if="canOpenPlugin(plugin)" type="button" class="synra-button touch-row-action" :aria-label="messages.plugins.openLabel(plugin.title)" :aria-busy="library.operations.busy.has(plugin.pluginId)" :disabled="library.operations.busy.has(plugin.pluginId)" @click="library.open(plugin)">
                {{ messages.plugins.openAction }}
              </button>
              <RouterLink v-else v-slot="{ href, navigate }" :to="{ path: '/plugins', query: { plugin: plugin.pluginId } }" custom>
                <a class="synra-button touch-row-action" :href="href" @click="navigate">
                  {{ messages.plugins.workflow.details }}
                </a>
              </RouterLink>
              <button type="button" data-variant="quiet" class="synra-button synra-icon-button touch-row-action" :aria-label="messages.home.workspace.unfavorite(plugin.title)" @click="favorites.remove(plugin.pluginId)">
                <span class="i-carbon-star-filled" aria-hidden="true" />
              </button>
            </div>
          </div>
          <ErrorNotice v-if="library.errors[plugin.pluginId]" :code="library.errors[plugin.pluginId]!.code" :detail="library.errors[plugin.pluginId]!.detail" />
        </li>
      </ul>
    </div>
  </section>
</template>

<script setup lang="ts">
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
  const pending = plugins.plugins.filter(plugin => plugin.state === 'awaiting_consent')
  const only = pending.length === 1
    ? pending[0]
    : undefined
  if (only) {
    return {
      ...words.finish,
      title: words.review(only.title),
      to: {
        path: '/plugins',
        query: { plugin: only.pluginId }
      }
    }
  }
  if (pending.length || (plugins.plugins.length && plugins.plugins.every(plugin => plugin.state === 'disabled')))
    return { ...words.finish, to: '/plugins' }
  if (devices.paired.length && !devices.online.length)
    return { ...words.offline, to: '/devices' }
  return undefined
})

const needsPluginSnapshot = computed(() => !plugins.hasSnapshot && (favorites.ids.length > 0 || devices.paired.length > 0))
watch(needsPluginSnapshot, (needed) => {
  if (needed)
    void library.load()
}, { immediate: true })
</script>
