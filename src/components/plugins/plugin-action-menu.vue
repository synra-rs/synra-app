<style scoped>
.plugin-menu {
  position: relative;
  flex-shrink: 0;
}

.plugin-menu-popup {
  position: absolute;
  z-index: 4;
  inset-block-start: calc(100% + 0.375rem);
  inset-inline-end: 0;
  display: grid;
  inline-size: min(15rem, calc(100vw - 2rem));
  max-block-size: min(23rem, 68dvh, var(--plugin-menu-space, 68dvh));
  overflow-y: auto;
  overscroll-behavior: contain;
  padding: 0.25rem;
  overflow-wrap: anywhere;
  border: 1px solid var(--synra-line);
  border-radius: var(--synra-radius-control);
  background: var(--synra-surface);
  box-shadow: var(--synra-shadow-popover, 0 0.5rem 1.5rem rgb(0 0 0 / 16%));
}

.plugin-menu-popup.opens-up {
  inset-block: auto calc(100% + 0.375rem);
}

.plugin-menu-popup.in-flow {
  position: static;
  inline-size: min(15rem, calc(100vw - max(1.25rem, env(safe-area-inset-left)) - max(1.25rem, env(safe-area-inset-right)) - 2px));
  max-block-size: none;
  margin-block-start: 0.375rem;
}

.plugin-menu-group {
  display: grid;
  gap: 0.125rem;
}

.plugin-menu-group + .plugin-menu-group {
  margin-block-start: 0.25rem;
  border-block-start: 1px solid var(--synra-line);
  padding-block-start: 0.25rem;
}

.plugin-menu-item {
  justify-content: flex-start;
  min-inline-size: 0;
  text-align: start;
}
</style>

<template>
  <div ref="root" class="plugin-menu" @focusout="onFocusOut" @keydown="onKeydown">
    <button :id="triggerId" ref="trigger" type="button" class="synra-button" :class="{ 'synra-icon-button': compact }" :data-variant="compact ? 'quiet' : undefined" :disabled="disabled" :aria-label="messages.plugins.workflow.more" aria-haspopup="menu" :aria-expanded="open" :aria-controls="open ? menuId : undefined" @click="open ? closeMenu() : openMenu()">
      <span v-if="!compact">{{ messages.plugins.workflow.more }}</span>
      <span :class="compact ? 'i-carbon-overflow-menu-horizontal' : 'i-carbon-chevron-down'" aria-hidden="true" />
    </button>
    <div v-if="open" :id="menuId" ref="menu" class="plugin-menu-popup" :class="{ 'opens-up': opensUp, 'in-flow': inFlow }" :style="{ '--plugin-menu-space': drawerSpace }" role="menu" :aria-labelledby="triggerId">
      <div v-for="(group, index) in groups" :key="index" class="plugin-menu-group" role="group">
        <button v-for="item in group" :key="item.key" type="button" role="menuitem" tabindex="-1" class="synra-button plugin-menu-item" :data-variant="item.key === 'remove' ? 'danger' : 'quiet'" @click="selectAction(item.key)">
          {{ item.label }}
        </button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import type { PluginSnapshot } from '@synra/protocol'
import type { PluginMenuAction } from '../../features/plugins/menu'
import { computed, nextTick, ref, useId, watch } from 'vue'
import { messages } from '../../messages'
import { useFavoritePluginsStore } from '../../stores/favorite-plugins'

type MenuAction = PluginMenuAction | 'favorite'
interface MenuItem { key: MenuAction, label: string }

const props = defineProps<{ plugin: PluginSnapshot, disabled?: boolean, compact?: boolean }>()
const emit = defineEmits<{ action: [action: PluginMenuAction] }>()
const favorites = useFavoritePluginsStore()
const triggerId = useId()
const menuId = useId()
const root = ref<HTMLElement>()
const trigger = ref<HTMLButtonElement>()
const menu = ref<HTMLElement>()
const open = ref(false)
const opensUp = ref(false)
const inFlow = ref(false)
const drawerSpace = ref<string>()
const groups = computed<MenuItem[][]>(() => {
  const { plugin, compact } = props
  const navigation: MenuItem[] = compact
    ? [
        { key: 'overview', label: messages.plugins.workflow.details },
        { key: 'permissions', label: messages.plugins.workflow.permissions },
        { key: 'audit', label: messages.plugins.audit.title }
      ]
    : []
  const manage: MenuItem[] = [
    { key: 'sync', label: messages.plugins.syncAction }
  ]
  if (!compact)
    manage.push({ key: 'audit', label: messages.plugins.audit.title })
  const maintenance: MenuItem[] = [
    plugin.localSource
      ? { key: 'reload', label: messages.plugins.workflow.reloadAction }
      : { key: 'check', label: messages.plugins.checkUpdates }
  ]
  if (plugin.update && !plugin.localSource)
    maintenance.push({ key: 'update', label: messages.plugins.updateAction })
  if (compact && plugin.hasUi) {
    const label = favorites.ids.includes(plugin.pluginId)
      ? messages.plugins.workflow.unfavorite
      : messages.plugins.workflow.favorite
    navigation.push({ key: 'favorite', label })
  }
  const destructive: MenuItem[] = [
    { key: 'remove', label: messages.plugins.removeAction }
  ]
  return [
    navigation,
    maintenance,
    manage,
    destructive
  ].filter(group => group.length)
})

function items() {
  return [
    ...(menu.value?.querySelectorAll<HTMLButtonElement>('button') ?? [])
  ]
}

async function openMenu(last = false): Promise<void> {
  if (props.disabled)
    return
  opensUp.value = false
  inFlow.value = false
  drawerSpace.value = undefined
  open.value = true
  await nextTick()
  if (!open.value || !trigger.value || !menu.value)
    return
  const box = trigger.value.getBoundingClientRect()
  const drawerBody = trigger.value.closest('.app-dialog--bottom .app-dialog__body')
  if (drawerBody) {
    // The drawer and anchor move together during entry. Its scrollport clips the absolute menu.
    const clip = drawerBody.getBoundingClientRect()
    const gap = Number.parseFloat(getComputedStyle(document.documentElement).fontSize) * 0.375
    const above = box.top - clip.top - gap
    const below = clip.bottom - box.bottom - gap
    opensUp.value = below < menu.value.offsetHeight && above > below
    const room = Math.floor(opensUp.value ? above : below)
    // In a short drawer, let its body scroll through the actions as part of the page.
    inFlow.value = room < (items()[0]?.offsetHeight ?? 0) * 2 + gap
    drawerSpace.value = `${Math.max(0, room)}px`
    await nextTick()
  }
  else {
    const spaceBelow = window.innerHeight - box.bottom
    opensUp.value = spaceBelow < menu.value.offsetHeight && box.top > spaceBelow
  }
  if (!open.value)
    return
  items().at(last
    ? -1
    : 0)?.focus()
}

function closeMenu(restoreFocus = true): void {
  open.value = false
  if (restoreFocus)
    trigger.value?.focus()
}

function selectAction(key: MenuAction): void {
  closeMenu()
  if (key === 'favorite')
    favorites.toggle(props.plugin.pluginId)
  else
    emit('action', key)
}

function onKeydown(event: KeyboardEvent): void {
  if (open.value && event.key === 'Escape') {
    event.preventDefault()
    event.stopPropagation()
    closeMenu()
    return
  }
  if (open.value && event.key === 'Tab') {
    closeMenu()
    return
  }
  if (!open.value && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) {
    event.preventDefault()
    void openMenu(event.key === 'ArrowUp')
    return
  }
  if (!open.value || !['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key))
    return
  const buttons = items()
  const current = buttons.findIndex(button => button === document.activeElement)
  const next = event.key === 'Home'
    ? 0
    : event.key === 'End'
      ? buttons.length - 1
      : (current + (event.key === 'ArrowDown'
          ? 1
          : -1) + buttons.length) % buttons.length
  event.preventDefault()
  buttons[next]?.focus()
}

function onFocusOut(event: FocusEvent): void {
  if (open.value && event.relatedTarget instanceof Node && !root.value?.contains(event.relatedTarget))
    closeMenu(false)
}

function onPointerDown(event: PointerEvent): void {
  if (open.value && event.target instanceof Node && !root.value?.contains(event.target))
    closeMenu(false)
}

watch(() => props.disabled, (value) => {
  if (value && open.value)
    closeMenu(false)
})
watch(open, (isOpen, _previous, onCleanup) => {
  if (!isOpen)
    return
  document.addEventListener('pointerdown', onPointerDown, true)
  onCleanup(() => document.removeEventListener('pointerdown', onPointerDown, true))
})
</script>
