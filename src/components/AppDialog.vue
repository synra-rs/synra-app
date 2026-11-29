<style>
.app-dialog-modal:not(.ant-modal-centered) {
  --app-dialog-top: min(100px, 12.5vh);
}

.app-dialog-modal:not(.ant-modal-centered) .ant-modal {
  top: var(--app-dialog-top);
}

.app-dialog-modal .ant-modal-content {
  display: flex;
  flex-direction: column;
  height: var(--app-dialog-height);
  max-height: calc(100vh - var(--app-dialog-top, 0px) - 3rem);
  max-height: calc(100dvh - var(--app-dialog-top, 0px) - 3rem);
}

.app-dialog-modal .ant-modal-header,
.app-dialog-modal .ant-modal-footer {
  flex: none;
}

.app-dialog-modal .ant-modal-body {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
}

.app-dialog-modal .ant-modal-body,
.app-drawer .ant-drawer-body {
  overscroll-behavior: contain;
}

.app-bottom-sheet .ant-drawer-content-wrapper {
  max-height: calc(100vh - 1rem);
  max-height: calc(100dvh - max(1rem, env(safe-area-inset-top)));
  translate: 0 var(--app-sheet-offset, 0px);
}

.app-bottom-sheet .ant-drawer-content {
  position: relative;
  border-start-start-radius: var(--synra-radius-surface);
  border-start-end-radius: var(--synra-radius-surface);
}

.app-bottom-sheet .ant-drawer-header,
.app-bottom-sheet .ant-drawer-body,
.app-bottom-sheet .ant-drawer-footer {
  padding-inline: max(1rem, env(safe-area-inset-left)) max(1rem, env(safe-area-inset-right));
}

.app-bottom-sheet .ant-drawer-body {
  padding-block: 1rem;
}

.app-bottom-sheet .ant-drawer-wrapper-body {
  padding-top: 2rem;
  padding-bottom: env(safe-area-inset-bottom);
}

.app-dialog-handle {
  position: absolute;
  inset: 0 0 auto;
  z-index: 1;
}

.app-bottom-sheet-dragging .ant-drawer-content-wrapper {
  transition: none;
}

.app-bottom-sheet .ant-drawer-footer {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 0.5rem;
}

@media (any-pointer: coarse) {
  .app-bottom-sheet .ant-drawer-footer .ant-btn {
    min-height: var(--synra-control-touch);
  }
}

body:has(
  .app-drawer.ant-drawer-open,
  .app-drawer .ant-drawer-content-wrapper[class*="-leave-active"],
  .app-dialog-modal:not([inert])
) .debug-bubble {
  visibility: hidden;
}
</style>

<template>
  <ADrawer
    v-if="isDrawer"
    :open="open"
    :title="showTitle ? title : undefined"
    :closable="false"
    :mask-closable="maskClosable"
    :keyboard="keyboard"
    :push="false"
    :autofocus="drawerAutofocus"
    :placement="bottomSheet ? 'bottom' : 'right'"
    :width="drawerWidth"
    :height="panelHeight"
    :root-class-name="drawerClasses"
    :content-wrapper-style="bottomSheet ? { '--app-sheet-offset': `${offset}px` } : {}"
    @close="emit('cancel')"
    @after-open-change="afterDrawerChange"
  >
    <div ref="drawerContent" class="min-w-0">
      <BottomSheetHandle v-if="bottomSheet && swipeClosable" class="app-dialog-handle" :drag="drag" />
      <slot :is-drawer="true" />
    </div>
    <template v-if="$slots.footer" #footer>
      <slot name="footer" :is-drawer="true" />
    </template>
  </ADrawer>
  <AModal
    v-else
    :open="open"
    :title="showTitle ? title : undefined"
    :width="width"
    :closable="closable"
    :mask-closable="maskClosable"
    :keyboard="keyboard"
    :footer="$slots.footer ? undefined : null"
    :wrap-props="{ 'aria-label': showTitle ? undefined : title, 'inert': !open || undefined }"
    :wrap-class-name="`app-dialog-modal ${dialogClass}`"
    :style="{ '--app-dialog-height': `${panelHeight}px` }"
    :after-close="afterClosed"
    :centered="centered"
    @cancel="emit('cancel')"
  >
    <slot :is-drawer="false" />
    <template v-if="$slots.footer" #footer>
      <slot name="footer" :is-drawer="false" />
    </template>
  </AModal>
</template>

<script setup lang="ts">
import { Drawer as ADrawer, Modal as AModal } from 'ant-design-vue'
import { computed, inject, nextTick, onBeforeUnmount, ref, watch, watchEffect, watchPostEffect } from 'vue'
import { hostEnvironmentKey } from '../app/host-environment'
import { useBottomSheetDrag } from '../composables/use-bottom-sheet-drag'
import { useNarrowLayout } from '../composables/use-narrow-layout'
import BottomSheetHandle from './BottomSheetHandle.vue'

const props = withDefaults(defineProps<{
  open: boolean
  title: string
  showTitle?: boolean
  drawer?: boolean
  drawerAutofocus?: boolean
  centered?: boolean
  dialogClass?: string
  width?: number
  height?: number
  closable?: boolean
  maskClosable?: boolean
  keyboard?: boolean
}>(), {
  width: 520,
  showTitle: true,
  drawerAutofocus: true,
  centered: true,
  dialogClass: '',
  closable: true,
  maskClosable: true,
  keyboard: true
})
const emit = defineEmits<{ cancel: [], closed: [], drawerOpened: [] }>()
const environment = inject(hostEnvironmentKey, undefined)
const narrow = useNarrowLayout()
function chooseSurface(): 'bottom' | 'right' | 'modal' {
  if (environment?.value?.kind === 'mobile' || narrow.value)
    return 'bottom'
  return props.drawer ? 'right' : 'modal'
}
const surface = ref(chooseSurface())
watchEffect(() => {
  if (props.open)
    surface.value = chooseSurface()
}, { flush: 'sync' })
const bottomSheet = computed(() => surface.value === 'bottom')
const isDrawer = computed(() => surface.value !== 'modal')
const panelHeight = computed(() => props.height ?? (props.drawer ? 480 : 360))
// Keep a clickable strip of the mask beside wide side drawers.
const drawerWidth = computed(() => `min(${props.width}px, calc(100vw - 3rem))`)
const swipeClosable = computed(() => props.maskClosable || props.keyboard)
const drag = useBottomSheetDrag(
  '.ant-drawer-content-wrapper',
  () => props.open && bottomSheet.value && swipeClosable.value,
  () => emit('cancel')
)
const { dragging, offset, stopTracking, resetDrag } = drag
const drawerClasses = computed(() => [
  'app-drawer',
  bottomSheet.value && 'app-bottom-sheet',
  dragging.value && 'app-bottom-sheet-dragging',
  props.drawer && 'app-details-drawer',
  props.dialogClass
].filter(Boolean).join(' '))
const drawerContent = ref<HTMLElement>()
let returnFocus: HTMLElement | undefined

watch([
  () => props.open,
  bottomSheet,
  swipeClosable
], ([open, bottom]) => {
  if (open || !bottom)
    resetDrag()
  else
    stopTracking()
})
onBeforeUnmount(stopTracking)

watch(() => isDrawer.value && props.open, (open) => {
  if (open && !returnFocus && document.activeElement instanceof HTMLElement)
    returnFocus = document.activeElement
  else if (!isDrawer.value)
    restoreFocus()
}, { immediate: true })
onBeforeUnmount(restoreFocus)

watchPostEffect((onCleanup) => {
  // Ant Design Vue 4's Drawer does not forward ARIA attributes to its portal.
  const drawer = drawerContent.value?.closest<HTMLElement>('.ant-drawer')
  if (!drawer)
    return
  drawer.setAttribute('role', 'dialog')
  drawer.setAttribute('aria-modal', 'true')
  drawer.setAttribute('aria-label', props.title)
  drawer.toggleAttribute('inert', !props.open)
  drawer.addEventListener('keydown', keepFocusInDrawer)
  onCleanup(() => drawer.removeEventListener('keydown', keepFocusInDrawer))
})

function restoreFocus(): void {
  const target = returnFocus
  returnFocus = undefined
  if (!target)
    return
  void nextTick(() => {
    if (target.isConnected && document.activeElement === document.body)
      target.focus({ preventScroll: true })
  })
}

function afterDrawerChange(open: boolean): void {
  if (open && props.open)
    emit('drawerOpened')
  else if (!open)
    afterClosed()
}

function afterClosed(): void {
  if (props.open)
    return
  resetDrag()
  restoreFocus()
  emit('closed')
}

function keepFocusInDrawer(event: KeyboardEvent): void {
  if (event.key !== 'Tab' || !(event.currentTarget instanceof HTMLElement))
    return
  const drawer = event.currentTarget
  const controls = [
    ...drawer.querySelectorAll<HTMLElement>('button, input, select, textarea, a[href], summary, [tabindex]')
  ]
    .filter(control => control.tabIndex >= 0 && !control.matches(':disabled') && control.getClientRects().length > 0)
  const next = event.shiftKey
    ? controls.at(-1)
    : controls[0]
  const edge = event.shiftKey
    ? controls[0]
    : controls.at(-1)
  if (event.target !== edge && controls.some(control => control === event.target))
    return
  event.preventDefault()
  next?.focus()
}
</script>
