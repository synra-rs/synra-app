<template>
  <Teleport to="body">
    <div
      v-if="fallback"
      ref="scrim"
      class="app-dialog-scrim"
      :style="{ '--app-dialog-depth': legacyDepth }"
      :data-surface="surface"
      :data-over-drawer="overDrawer || undefined"
      aria-hidden="true"
      @click="cancelFromBackdrop"
    />
    <dialog
      ref="dialog"
      class="app-dialog"
      :class="[`app-dialog--${surface}`, dialogClass, { 'app-dialog--dragging': dragging }]"
      :style="{ '--app-dialog-width': `${width}px`, '--app-dialog-height': height && `${height}px`, '--app-sheet-offset': `${offset}px`, '--app-dialog-depth': legacyDepth }"
      :data-fallback="fallback || undefined"
      :data-over-drawer="overDrawer || undefined"
      :aria-label="title"
      aria-modal="true"
      role="dialog"
      @cancel.prevent="cancelFromKeyboard"
      @keydown="onKeydown"
      @pointerdown="onPointerDown"
      @click="onBackdropClick"
    >
      <div v-if="rendered" class="app-dialog__panel" :inert="!open">
        <BottomSheetHandle v-if="bottomSheet && swipeClosable" :drag="drag" />
        <header v-if="showTitle || closable" class="app-dialog__header">
          <h2 v-if="showTitle" ref="heading" class="app-dialog__title" tabindex="-1">
            {{ title }}
          </h2>
          <button v-if="closable" type="button" class="synra-button app-dialog__close" data-variant="quiet" :aria-label="messages.window.close" @click="canInteract() && emit('cancel')">
            <span class="i-carbon-close" aria-hidden="true" />
          </button>
        </header>
        <div class="app-dialog__body" tabindex="-1">
          <slot :is-drawer="isDrawer" />
        </div>
        <footer v-if="$slots.footer" class="app-dialog__footer">
          <slot name="footer" :is-drawer="isDrawer" />
        </footer>
      </div>
    </dialog>
  </Teleport>
</template>

<script setup lang="ts">
import { computed, inject, onBeforeUnmount, ref, watch, watchEffect } from 'vue'
import { hostEnvironmentKey } from '../app/host-environment'
import { createLegacyDialogLayer } from '../app/legacy-dialog'
import { useBottomSheetDrag } from '../composables/use-bottom-sheet-drag'
import { useDialogMotion } from '../composables/use-dialog-motion'
import { useNarrowLayout } from '../composables/use-narrow-layout'
import { messages } from '../messages'
import { isComposing } from '../utils/keyboard'
import BottomSheetHandle from './BottomSheetHandle.vue'
import './app-dialog.css'

const props = withDefaults(defineProps<{
  open: boolean
  title: string
  showTitle?: boolean
  drawer?: boolean
  overDrawer?: boolean
  drawerAutofocus?: boolean
  unmountContent?: boolean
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
  dialogClass: '',
  closable: true,
  maskClosable: true,
  keyboard: true
})
const emit = defineEmits<{ cancel: [], closed: [], drawerOpened: [] }>()
const environment = inject(hostEnvironmentKey, undefined)
const narrow = useNarrowLayout()
const dialog = ref<HTMLDialogElement>()
const scrim = ref<HTMLElement>()
const heading = ref<HTMLElement>()
const rendered = ref(props.open)
const fallback = ref(false)
const legacyDepth = ref(0)
const surface = ref<'bottom' | 'right' | 'modal'>('modal')
const bottomSheet = computed(() => surface.value === 'bottom')
const isDrawer = computed(() => surface.value !== 'modal')
const swipeClosable = computed(() => props.maskClosable || props.keyboard)
const drag = useBottomSheetDrag('.app-dialog', () => canInteract() && bottomSheet.value && swipeClosable.value, () => emit('cancel'))
const { dragging, offset, stopTracking, resetDrag } = drag
const motion = useDialogMotion(() => scrim.value)
let returnFocus: HTMLElement | undefined
let returnSurface: HTMLDialogElement | null = null
let beganOnBackdrop = false
let compositionEscape = false
let legacyLayer: ReturnType<typeof createLegacyDialogLayer> | undefined

function canInteract(): boolean {
  return props.open && (legacyLayer?.isTop() ?? true)
}

watch([bottomSheet, swipeClosable], ([bottom, swipe]) => {
  if (!bottom || !swipe)
    resetDrag()
})

watchEffect(() => {
  if (props.open) {
    rendered.value = true
    surface.value = props.overDrawer
      ? 'modal'
      : environment?.value?.kind === 'mobile' || narrow.value
        ? 'bottom'
        : props.drawer
          ? 'right'
          : 'modal'
  }
}, { flush: 'sync' })

watch([
  dialog,
  () => props.open
], ([node, open]) => {
  if (!node)
    return
  if (open) {
    resetDrag()
    if (!node.hasAttribute('open')) {
      const active = document.activeElement
      returnFocus = active instanceof HTMLElement
        ? active
        : undefined
      if (typeof node.showModal === 'function') {
        returnSurface = returnFocus?.closest<HTMLDialogElement>('dialog[open]') ?? (props.overDrawer
          ? document.querySelector('dialog[open][data-presented]')
          : null)
        node.showModal()
        if (props.drawerAutofocus)
          heading.value?.focus({ preventScroll: true })
      }
      else {
        showFallback(node)
      }
    }
    legacyLayer?.present()
    motion.enter(node)
    if (isDrawer.value)
      emit('drawerOpened')
    return
  }
  if (!node.hasAttribute('open'))
    return
  stopTracking()
  motion.leave(node, () => finishClose(node))
}, { flush: 'post' })

function finishClose(node: HTMLDialogElement): void {
  if (props.open)
    return
  closeDialog(node)
  if (props.unmountContent)
    rendered.value = false
  resetDrag()
  emit('closed')
}

function showFallback(node: HTMLDialogElement): void {
  fallback.value = true
  node.setAttribute('open', '')
  legacyLayer = createLegacyDialogLayer({
    node,
    focus: () => {
      const initial = props.drawerAutofocus ? heading.value : undefined
      const field = node.querySelector<HTMLElement>('input:not(:disabled), select:not(:disabled), textarea:not(:disabled)')
      const body = node.querySelector<HTMLElement>('.app-dialog__body')
      ;(initial ?? field ?? body)?.focus({ preventScroll: true })
    },
    isInteractive: () => props.open,
    setDepth: depth => legacyDepth.value = depth
  })
}

function closeDialog(node: HTMLDialogElement): void {
  const previous = returnFocus
  returnFocus = undefined
  const underlay = returnSurface
  returnSurface = null
  if (legacyLayer) {
    fallback.value = false
    node.removeAttribute('open')
    legacyLayer.release(previous)
    legacyLayer = undefined
  }
  else {
    node.close()
    const active = document.activeElement
    if (active === document.body || node.contains(active)) {
      if (previous?.isConnected)
        previous.focus({ preventScroll: true })
      const restored = document.activeElement
      if ((restored === document.body || node.contains(restored)) && underlay?.hasAttribute('open'))
        underlay.querySelector<HTMLElement>('.app-dialog__title, .app-dialog__body')?.focus({ preventScroll: true })
    }
  }
}

function onKeydown(event: KeyboardEvent): void {
  if (!canInteract())
    return
  if (event.key === 'Escape') {
    compositionEscape = isComposing(event) || event.defaultPrevented
    if (fallback.value && !compositionEscape) {
      event.preventDefault()
      cancelFromKeyboard()
    }
  }
  if (event.key !== 'Tab' || !dialog.value)
    return
  const controls = Array.from(dialog.value.querySelectorAll<HTMLElement>('button, input, select, textarea, a[href], summary, [tabindex]'))
    .filter(control => control.tabIndex >= 0 && !control.matches(':disabled') && control.getClientRects().length > 0)
  const first = controls[0]
  const last = controls[controls.length - 1]
  if (!controls.includes(document.activeElement as HTMLElement) || document.activeElement === (event.shiftKey ? first : last)) {
    event.preventDefault()
    const target = event.shiftKey ? last : first
    target?.focus()
  }
}

function cancelFromKeyboard(): void {
  if (canInteract() && props.keyboard && !compositionEscape)
    emit('cancel')
  compositionEscape = false
}

function onPointerDown(event: PointerEvent): void {
  beganOnBackdrop = event.target === event.currentTarget
}

function onBackdropClick(event: MouseEvent): void {
  if (beganOnBackdrop && event.target === event.currentTarget)
    cancelFromBackdrop()
  beganOnBackdrop = false
}

function cancelFromBackdrop(): void {
  if (canInteract() && props.maskClosable)
    emit('cancel')
}

onBeforeUnmount(() => {
  motion.cancel()
  stopTracking()
  if (dialog.value?.hasAttribute('open'))
    closeDialog(dialog.value)
})
</script>
