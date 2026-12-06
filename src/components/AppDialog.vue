<template>
  <Teleport to="body">
    <div v-if="fallback" ref="scrim" class="app-dialog-scrim" :data-surface="surface" aria-hidden="true" @click="cancelFromBackdrop" />
    <dialog
      ref="dialog"
      class="app-dialog"
      :class="[`app-dialog--${surface}`, dialogClass, { 'app-dialog--dragging': dragging }]"
      :style="{ '--app-dialog-width': `${width}px`, '--app-dialog-height': height && `${height}px`, '--app-sheet-offset': `${offset}px` }"
      :data-fallback="fallback || undefined"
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
          <button v-if="closable" type="button" class="synra-button app-dialog__close" data-variant="quiet" :aria-label="messages.window.close" @click="emit('cancel')">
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
import { hideMainFromAssistiveTechnology } from '../app/legacy-dialog'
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
const surface = ref<'bottom' | 'right' | 'modal'>('modal')
const bottomSheet = computed(() => surface.value === 'bottom')
const isDrawer = computed(() => surface.value !== 'modal')
const swipeClosable = computed(() => props.maskClosable || props.keyboard)
const drag = useBottomSheetDrag('.app-dialog', () => props.open && bottomSheet.value && swipeClosable.value, () => emit('cancel'))
const { dragging, offset, stopTracking, resetDrag } = drag
const motion = useDialogMotion(() => scrim.value)
let returnFocus: HTMLElement | undefined
let beganOnBackdrop = false
let compositionEscape = false
let restoreBackdropAccessibility: (() => void) | undefined

watch([bottomSheet, swipeClosable], ([bottom, swipe]) => {
  if (!bottom || !swipe)
    resetDrag()
})

watchEffect(() => {
  if (props.open) {
    rendered.value = true
    surface.value = environment?.value?.kind === 'mobile' || narrow.value
      ? 'bottom'
      : props.drawer ? 'right' : 'modal'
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
    if (!node.open) {
      const active = document.activeElement
      returnFocus = active instanceof HTMLElement
        ? active
        : undefined
      if (typeof node.showModal === 'function')
        node.showModal()
      else
        showFallback(node)
      if (props.drawerAutofocus)
        heading.value?.focus({ preventScroll: true })
    }
    motion.enter(node)
    if (isDrawer.value)
      emit('drawerOpened')
    return
  }
  if (!node.open)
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
  const active = document.activeElement
  if ((active === document.body || node.contains(active)) && returnFocus?.isConnected)
    returnFocus.focus({ preventScroll: true })
  returnFocus = undefined
  emit('closed')
}

function showFallback(node: HTMLDialogElement): void {
  fallback.value = true
  node.open = true
  const firstControl = node.querySelector<HTMLElement>('button:not(:disabled), input:not(:disabled), .app-dialog__body')
  firstControl?.focus({ preventScroll: true })
  const restoreMain = hideMainFromAssistiveTechnology()
  const preserveFocus = (event: FocusEvent): void => {
    const target = event.target
    if (!(target instanceof HTMLElement) || node.contains(target))
      return
    if (props.open)
      (heading.value ?? firstControl)?.focus({ preventScroll: true })
    else if (!target.closest('dialog[open]'))
      target.blur()
  }
  document.addEventListener('focusin', preserveFocus)
  restoreBackdropAccessibility = () => {
    document.removeEventListener('focusin', preserveFocus)
    restoreMain()
  }
}

function closeDialog(node: HTMLDialogElement): void {
  if (fallback.value) {
    fallback.value = false
    node.open = false
    restoreBackdropAccessibility?.()
    restoreBackdropAccessibility = undefined
  }
  else {
    node.close()
  }
}

function onKeydown(event: KeyboardEvent): void {
  if (event.key === 'Escape') {
    compositionEscape = isComposing(event) || event.defaultPrevented
    if (fallback.value && !compositionEscape) {
      event.preventDefault()
      cancelFromKeyboard()
    }
  }
  if (event.key !== 'Tab' || !props.open || !dialog.value)
    return
  const controls = Array.from(dialog.value.querySelectorAll<HTMLElement>('button, input, select, textarea, a[href], summary, [tabindex]'))
    .filter(control => control.tabIndex >= 0 && !control.matches(':disabled') && control.getClientRects().length > 0)
  const first = controls[0]
  const last = controls.at(-1)
  if (!controls.includes(document.activeElement as HTMLElement) || document.activeElement === (event.shiftKey ? first : last)) {
    event.preventDefault()
    const target = event.shiftKey ? last : first
    target?.focus()
  }
}

function cancelFromKeyboard(): void {
  if (props.open && props.keyboard && !compositionEscape)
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
  if (props.open && props.maskClosable)
    emit('cancel')
}

onBeforeUnmount(() => {
  motion.cancel()
  stopTracking()
  if (dialog.value?.open)
    closeDialog(dialog.value)
})
</script>
