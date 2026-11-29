import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'

import { icons } from '../../app/icon-map'
import { kernel } from '../../app/kernel'
import { PAGES } from '../../app/router'
import { useAnimatedDialog } from '../../composables/use-animated-dialog'
import { messages } from '../../messages'
import { useDevicesStore } from '../../stores/devices'
import { useHasOpenDialog } from '../../stores/dialogs'
import { usePluginsStore } from '../../stores/plugins'
import { guardCompositionEscape, isComposing } from '../../utils/keyboard'

export function useSearchPalette() {
  interface Item {
    id: string
    label: string
    detail?: string
    icon: string
    group: 'plugins' | 'settings' | 'devices' | 'pages'
    to: string
  }

  const router = useRouter()
  const plugins = usePluginsStore()
  const devices = useDevicesStore()
  const pluginRead = ref<'idle' | 'loading' | 'failed'>('idle')
  const pluginStatus = computed(() => plugins.hasSnapshot ? 'ready' : pluginRead.value)

  async function loadPlugins(): Promise<void> {
    if (plugins.hasSnapshot || pluginRead.value === 'loading')
      return
    pluginRead.value = 'loading'
    const result = await plugins.read(kernel)
    pluginRead.value = result.ok ? 'idle' : 'failed'
  }

  const open = ref(false)
  const hasOpenDialog = useHasOpenDialog()
  const { visible, close, leave, finishClose } = useAnimatedDialog(90, closeSearch, { requested: open })
  const query = ref('')
  const field = ref<{ focus: () => void, $el: HTMLElement }>()
  const returnFocus = ref<HTMLElement>()
  function setField(value: unknown): void {
    if (value === field.value)
      return
    field.value = value as typeof field.value
    if (field.value && open.value)
      void nextTick(focusSearch)
  }
  const activeId = ref<string>()

  const SETTINGS_SECTIONS = [
    'general',
    'security',
    'plugins',
    'diagnostics',
    'about'
  ] as const

  function optionDomId(id: string): string {
    return `search-option-${encodeURIComponent(id)}`
  }

  const items = computed<readonly Item[]>(() => [
    ...plugins.plugins.map(plugin => ({
      id: `plugin:${plugin.pluginId}`,
      label: plugin.title,
      detail: plugin.pluginId,
      icon: icons.pages.plugins,
      group: 'plugins' as const,
      to: `/plugins?plugin=${encodeURIComponent(plugin.pluginId)}`
    })),
    ...SETTINGS_SECTIONS.map(section => ({
      id: `settings:${section}`,
      label: messages.settings.categories[section],
      icon: icons.pages.settings,
      group: 'settings' as const,
      to: `/settings?category=${section}`
    })),
    ...devices.cards.map(card => ({
      id: `device:${card.deviceId}`,
      label: card.displayName,
      detail: card.platform,
      icon: icons.pages.devices,
      group: 'devices' as const,

      to: `/devices?device=${encodeURIComponent(card.deviceId)}`
    })),
    ...PAGES.map(page => ({
      id: `page:${page.path}`,
      label: page.label,
      icon: page.icon,
      group: 'pages' as const,
      to: page.path
    }))
  ])

  const results = computed<readonly Item[]>(() => {
    const needle = query.value.trim().toLowerCase()
    if (needle === '')
      return items.value.filter(item => item.group === 'pages' || item.group === 'settings')
    return items.value.filter(item =>
      item.label.toLowerCase().includes(needle)
      || (item.detail ?? '').toLowerCase().includes(needle)
    )
  })

  const GROUP_LABELS = computed(() => ({
    plugins: messages.search.groups.plugins,
    settings: messages.search.groups.settings,
    devices: messages.search.groups.devices,
    pages: messages.search.groups.pages
  }))

  const grouped = computed(() => {
    const order = [
      'plugins',
      'settings',
      'devices',
      'pages'
    ] as const
    return order
      .map(id => ({
        id,
        label: GROUP_LABELS.value[id],
        items: results.value.filter(item => item.group === id)
      }))
      .filter(group => group.items.length > 0)
  })

  watch(results, (value) => {
    activeId.value = value[0]?.id
  })

  function show(trigger?: HTMLElement): void {
    if (hasOpenDialog.value)
      return
    const candidate = trigger ?? (document.activeElement instanceof HTMLElement
      ? document.activeElement
      : undefined)
    returnFocus.value = candidate?.isConnected ? candidate : undefined
    open.value = true
    query.value = ''
    void loadPlugins()
    void nextTick(() => field.value?.focus())
  }

  function focusSearch(): void {
    const input = field.value
    const dialog = input?.$el instanceof HTMLElement
      ? input.$el.closest('[role="dialog"]')
      : undefined
    if (visible.value && input && !dialog?.hasAttribute('inert') && !dialog?.contains(document.activeElement))
      input.focus()
  }

  function closeSearch(): void {
    open.value = false
    const target = returnFocus.value
    returnFocus.value = undefined
    void nextTick(() => {
      if (!hasOpenDialog.value && target?.isConnected)
        target.focus({ preventScroll: true })
    })
  }

  function clearQuery(): void {
    query.value = ''
    field.value?.focus()
  }

  function choose(item: Item): void {
    leave(() => {
      open.value = false
      returnFocus.value = undefined
      void router.push(item.to)
    })
  }

  function onKeydown(event: KeyboardEvent): void {
    guardCompositionEscape(event)
    if (isComposing(event))
      return
    if (event.key === 'Escape') {
      event.preventDefault()
      close()
      return
    }
    if (event.key === 'Enter') {
      event.preventDefault()
      const chosen = results.value.find(item => item.id === activeId.value)
      if (chosen)
        choose(chosen)
      return
    }
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp')
      return
    event.preventDefault()
    const list = results.value
    if (list.length === 0)
      return
    const at = list.findIndex(item => item.id === activeId.value)
    const next = event.key === 'ArrowDown'
      ? (at + 1) % list.length
      : (at - 1 + list.length) % list.length
    activeId.value = list[next]?.id
    if (activeId.value)
      document.getElementById(optionDomId(activeId.value))?.scrollIntoView?.({ block: 'nearest' })
  }

  function isTyping(target: EventTarget | null): boolean {
    if (!(target instanceof HTMLElement))
      return false
    if (target.isContentEditable)
      return true
    const tag = target.tagName
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT'
  }

  function onGlobalKeydown(event: KeyboardEvent): void {
    const commandK = (event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k'
    const slash = event.key === '/' && !event.metaKey && !event.ctrlKey && !event.altKey
    if (!commandK && !slash)
      return

    if (isComposing(event))
      return
    if (!commandK && isTyping(event.target))
      return
    if (!visible.value && hasOpenDialog.value)
      return
    event.preventDefault()
    if (visible.value)
      void nextTick(() => field.value?.focus())
    else
      show()
  }

  onMounted(() => window.addEventListener('keydown', onGlobalKeydown))
  onUnmounted(() => window.removeEventListener('keydown', onGlobalKeydown))

  return {
    visible,
    query,
    setField,
    clearQuery,
    loadPlugins,
    pluginStatus,
    activeId,
    results,
    grouped,
    optionDomId,
    show,
    close,
    finishClose,
    focusSearch,
    choose,
    onKeydown
  }
}
