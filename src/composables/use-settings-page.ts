import type { IpcError } from '@synra/protocol'
import type { Operation } from '../features/settings/writes'
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { onBeforeRouteLeave, useRoute, useRouter } from 'vue-router'
import { kernel } from '../app/kernel'
import { useDeviceName } from '../features/settings/use-device-name'
import { usePluginPreferences } from '../features/settings/use-plugin-preferences'
import { useSettingsWrites } from '../features/settings/writes'
import { messages } from '../messages'
import { useDevicesStore } from '../stores/devices'
import { useSettingsStore } from '../stores/settings'
import { useAnimatedDialog } from './use-animated-dialog'

export function useSettingsPage() {
  const categories = [
    'general',
    'security',
    'plugins',
    'diagnostics',
    'about'
  ] as const
  type Category = typeof categories[number]

  const category = ref<Category>('general')
  const route = useRoute()
  const router = useRouter()
  watch(() => route.query.category, () => {
    const asked = categories.find(item => item === route.query.category)
    if (asked)
      category.value = asked
  }, { immediate: true })
  function selectCategory(value: unknown): void {
    const next = categories.find(item => item === value)
    if (!next)
      return
    category.value = next
    if (route.query.category !== undefined) {
      const { category: _category, ...query } = route.query
      void router.replace({ path: route.path, query, hash: route.hash })
    }
  }
  const settings = useSettingsStore()
  const devices = useDevicesStore()
  const readError = ref<IpcError>()
  const loading = ref(false)
  let disposed = false
  const writes = useSettingsWrites(() => disposed, resetPluginDrafts)
  const { errors, busy, saved, needsRead, anyBusy, configReady, writeSetting } = writes
  const { resetDrafts, ...pluginPreferences } = usePluginPreferences(writes)
  function resetPluginDrafts(operation: Operation): void {
    resetDrafts(operation)
  }
  const nameEditor = useDeviceName(writes, () => disposed, () => category.value === 'general')
  const { renaming, nameDirty, nameConflict, saveName } = nameEditor
  const askCancel = computed(() => settings.value('transfers.confirmCancel') !== false)
  const debugConsole = computed(() => settings.value('ui.debugConsole') !== false)
  const notifyOnReceive = computed(() => settings.value('transfers.notifyOnReceive') !== false)
  const languageOptions = computed(() => [
    { value: 'system', label: messages.settings.language.system },
    { value: 'zh-CN', label: messages.settings.language.chinese },
    { value: 'en', label: messages.settings.language.english }
  ])
  async function saveLanguage(value: unknown): Promise<void> {
    if (value === 'system' || value === 'en' || value === 'zh-CN') {
      await writeSetting('language', {
        set: { 'ui.locale': value }
      })
    }
  }
  const trusted = computed(() => {
    const raw = settings.value('transfers.acceptFrom')
    return (Array.isArray(raw)
      ? raw.filter((id): id is string => typeof id === 'string')
      : []).map(id => ({ id, name: devices.get(id)?.displayName ?? id }))
  })
  const removingId = ref<string>()
  async function forgetTrusted(id: string): Promise<void> {
    if (busy.trusted || needsRead.trusted)
      return
    removingId.value = id
    const remaining = trusted.value.filter(device => device.id !== id).map(device => device.id)
    await writeSetting('trusted', remaining.length
      ? {
          set: { 'transfers.acceptFrom': remaining }
        }
      : {
          unset: ['transfers.acceptFrom']
        })
  }
  const launchAtLogin = ref(false)
  const launchAtLoginUnavailable = ref(false)
  async function loadLaunchAtLogin(): Promise<void> {
    try {
      const { isEnabled } = await import('@tauri-apps/plugin-autostart')
      launchAtLogin.value = await isEnabled()
    }
    catch {
      launchAtLoginUnavailable.value = true
    }
  }
  async function saveLaunchAtLogin(value: boolean): Promise<void> {
    if (busy.startup || launchAtLoginUnavailable.value)
      return
    busy.startup = true
    errors.startup = undefined
    saved.startup = false
    try {
      const { enable, disable, isEnabled } = await import('@tauri-apps/plugin-autostart')
      if (value)
        await enable()
      else
        await disable()
      launchAtLogin.value = await isEnabled()
      saved.startup = true
    }
    catch {
      errors.startup = { code: 'internal', message: 'error.internal', retryable: false }
    }
    finally {
      busy.startup = false
    }
  }
  const hasDrafts = computed(() => (renaming.value && (nameDirty.value || needsRead.name)) || pluginPreferences.pluginDrafts.value)
  const leaveOpen = ref(false)
  const { visible: leaveVisible, close: closeLeave, leave: animateLeave, finishClose: finishLeaveClose } = useAnimatedDialog(60, () => resolveLeave(false), {
    requested: leaveOpen,
    canClose: () => !anyBusy.value
  })
  function confirmLeave(): void {
    animateLeave(() => resolveLeave(true))
  }
  let leaveResolve: ((leave: boolean) => void) | undefined
  function resolveLeave(leave: boolean): void {
    leaveOpen.value = false
    leaveResolve?.(leave)
    leaveResolve = undefined
  }
  onBeforeRouteLeave(() => {
    if (!hasDrafts.value && !anyBusy.value)
      return true
    if (leaveResolve)
      return false
    leaveOpen.value = true
    return new Promise<boolean>((resolve) => {
      leaveResolve = resolve
    })
  })
  async function saveAndLeave(): Promise<void> {
    if (anyBusy.value)
      return
    if (nameConflict.value || pluginPreferences.registryConflict.value || pluginPreferences.retentionConflict.value) {
      category.value = nameConflict.value ? 'general' : 'plugins'
      closeLeave()
      return
    }
    if (renaming.value && !await saveName()) {
      category.value = 'general'
      closeLeave()
      return
    }
    if (!await pluginPreferences.saveRegistry() || !await pluginPreferences.saveRetention()) {
      category.value = 'plugins'
      closeLeave()
      return
    }
    confirmLeave()
  }
  function beforeUnload(event: BeforeUnloadEvent): void {
    if (hasDrafts.value || anyBusy.value) {
      event.preventDefault()
      event.returnValue = ''
    }
  }
  async function load(): Promise<void> {
    if (loading.value)
      return
    loading.value = true
    const [config, name] = await Promise.all([
      settings.read(kernel),
      devices.readIdentity(kernel)
    ])
    if (!disposed) {
      if (config.ok)
        configReady.value = true
      readError.value = !config.ok
        ? config.error
        : !name.ok
            ? name.error
            : undefined
    }
    loading.value = false
  }
  onMounted(() => {
    void load()
    void loadLaunchAtLogin()
    window.addEventListener('beforeunload', beforeUnload)
  })
  onUnmounted(() => {
    disposed = true
    resolveLeave(false)
    window.removeEventListener('beforeunload', beforeUnload)
  })
  return {
    category,
    selectCategory,
    ...nameEditor,
    readError,
    loading,
    askCancel,
    debugConsole,
    notifyOnReceive,
    languageOptions,
    saveLanguage,
    ...pluginPreferences,
    trusted,
    removingId,
    forgetTrusted,
    launchAtLogin,
    launchAtLoginUnavailable,
    saveLaunchAtLogin,
    hasDrafts,
    closeLeave,
    confirmLeave,
    finishLeaveClose,
    saveAndLeave,
    load,
    ...writes,
    leaveVisible
  }
}
