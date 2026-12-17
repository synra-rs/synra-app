<style src="./app/shell.css"></style>

<template>
  <div class="screen" :data-layout="layout.size" :data-navigation="layout.navigation" :data-keyboard-occluded="keyboardOccluded || undefined" :class="{ 'mobile-host': environment?.kind === 'mobile' }">
    <PluginSyncPrompt />
    <TransferPrompt />
    <PairingPrompt />
    <InputPrompt />
    <DebugConsole />
    <SearchPalette ref="searchPalette" />
    <div class="app-shell">
      <AppNavigation v-if="layout.navigation !== 'bottom'" :rail="layout.navigation === 'rail'" />
      <main ref="contentPane" tabindex="0" :aria-label="messages.app.content" class="app-content">
        <div class="app-content__inner">
          <NoticeHost :online="online" :hint="backHint" />
          <CrashNotice />
          <RouterView />
        </div>
      </main>
      <AppNavigation v-if="layout.navigation === 'bottom'" bottom :rail="false" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, provide, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { hostEnvironment, hostEnvironmentKey } from './app/host-environment'
import { kernel } from './app/kernel'
import { locale, watchSystemLocale } from './app/locale'
import { useNetworkStatus } from './app/network'
import { openSearchKey } from './app/search-entry'
import { useHostBack } from './app/use-host-back'
import { useKeyboardOcclusion } from './app/use-keyboard-occlusion'
import { useViewportLayout } from './app/viewport'
import AppNavigation from './components/AppNavigation.vue'
import CrashNotice from './components/CrashNotice.vue'
import DebugConsole from './components/DebugConsole.vue'
import InputPrompt from './components/InputPrompt.vue'
import NoticeHost from './components/NoticeHost.vue'
import PairingPrompt from './components/PairingPrompt.vue'
import PluginSyncPrompt from './components/PluginSyncPrompt.vue'
import SearchPalette from './components/SearchPalette.vue'
import TransferPrompt from './components/TransferPrompt.vue'
import { messages } from './messages'
import { useDevicesStore } from './stores/devices'
import { useSettingsStore } from './stores/settings'

const route = useRoute()
const router = useRouter()
const devices = useDevicesStore()
const settings = useSettingsStore()
const online = useNetworkStatus()
const backHint = ref('')
let hintTimer: number | undefined
const contentPane = ref<HTMLElement>()
const searchPalette = ref<{ show: (trigger?: HTMLElement) => void }>()
provide(openSearchKey, trigger => searchPalette.value?.show(trigger))
const environment = computed(() => hostEnvironment(window, devices.identity?.platform))
provide(hostEnvironmentKey, environment)
const layout = useViewportLayout()
const keyboardOccluded = useKeyboardOcclusion(() => environment.value?.kind === 'mobile')
let stopStartup: (() => void) | undefined

watch(locale, value => document.documentElement.lang = value, { immediate: true })
watch(() => route.path, () => {
  contentPane.value?.scrollTo?.({ top: 0, left: 0 })
  contentPane.value?.focus({ preventScroll: true })
}, { flush: 'post' })
useHostBack(environment, router, () => {
  backHint.value = messages.app.backAgainToExit
  window.clearTimeout(hintTimer)
  hintTimer = window.setTimeout(() => backHint.value = '', 2000)
})

onMounted(() => {
  stopStartup = watchSystemLocale()

  void devices.read(kernel).catch((error: unknown) => console.warn('Synra device snapshot', error))
  void settings.read(kernel).catch((error: unknown) => console.warn('Synra settings', error))
})
onUnmounted(() => {
  stopStartup?.()
  window.clearTimeout(hintTimer)
})
</script>
