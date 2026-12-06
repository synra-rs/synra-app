<style scoped>
.page-tabs {
  display: grid;
  align-items: start;
  gap: 1rem 1.5rem;
  min-width: 0;
}

.page-tabs--vertical {
  grid-template-columns: minmax(7.5rem, 10rem) minmax(0, 1fr);
}

.page-tabs__bar {
  display: flex;
  flex-wrap: wrap;
  gap: 0.25rem;
  padding-block-end: 0.4rem;
  border-block-end: 1px solid var(--synra-line);
}

.page-tabs--vertical .page-tabs__bar {
  flex-direction: column;
  flex-wrap: nowrap;
  padding: 0;
  border: 0;
}

.page-tabs__bar button {
  position: relative;
  justify-content: start;
  min-height: 2.5rem;
  text-align: start;
  white-space: normal;
}

.page-tabs__bar button[aria-selected='true'] {
  background: var(--synra-selection);
  color: var(--synra-primary-ink);
  font-weight: 700;
}

.page-tabs__picker {
  display: grid;
  gap: 0.35rem;
  color: var(--synra-ink-dim);
}

.page-tabs__panels {
  min-width: 0;
}

.page-tabs--scroll-panels {
  flex: 1;
  min-height: 0;
  grid-template-rows: auto minmax(0, 1fr);
  align-items: stretch;
}

.page-tabs--scroll-panels.page-tabs--vertical {
  grid-template-rows: minmax(0, 1fr);
}

.page-tabs--scroll-panels .page-tabs__panels {
  display: flex;
  min-height: 0;
  flex-direction: column;
}

.page-tabs--scroll-panels .page-tabs__panel {
  flex: 1;
  min-height: 0;
  padding-block-end: 1rem;
  overflow: auto;
  overscroll-behavior: contain;
  scrollbar-gutter: stable;
}

@media (any-pointer: coarse) {
  .page-tabs__bar button {
    min-height: 2.75rem;
  }
}
</style>

<template>
  <div class="page-tabs" :class="{ 'page-tabs--vertical': vertical, 'page-tabs--scroll-panels': scrollPanels }">
    <label v-if="compact" class="page-tabs__picker">
      <span>{{ compactPicker?.label }}</span>
      <select class="synra-input" :value="activeKey" @change="selectCompact">
        <option v-for="item in items" :key="item.key" :value="item.key">
          {{ item.label }}
        </option>
      </select>
    </label>
    <div
      v-else
      class="page-tabs__bar"
      role="tablist"
      :aria-label="label"
      :aria-orientation="vertical ? 'vertical' : 'horizontal'"
      @keydown="onKeydown"
    >
      <button
        v-for="item in items"
        :id="tabId(item.key)"
        :key="item.key"
        type="button"
        role="tab"
        class="synra-button"
        data-variant="quiet"
        :tabindex="item.key === activeKey ? 0 : -1"
        :aria-selected="item.key === activeKey"
        :aria-controls="panelId(item.key)"
        @click="select(item.key)"
      >
        {{ item.label }}
      </button>
    </div>
    <div class="page-tabs__panels">
      <section
        v-for="item in items"
        v-show="item.key === activeKey"
        :id="panelId(item.key)"
        :key="item.key"
        class="page-tabs__panel"
        :role="compact ? undefined : 'tabpanel'"
        :aria-labelledby="compact ? undefined : tabId(item.key)"
        :tabindex="scrollPanels ? 0 : undefined"
      >
        <slot v-if="mounted.has(item.key)" :name="item.key" />
      </section>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, shallowReactive, useId, watch } from 'vue'
import { useViewportLayout } from '../app/viewport'

const props = defineProps<{
  activeKey: string
  items: readonly { key: string, label: string }[]
  horizontal?: boolean
  label?: string
  compactPicker?: { label: string }
  scrollPanels?: boolean
}>()
const emit = defineEmits<{ 'change': [key: string], 'update:activeKey': [key: string] }>()
const layout = useViewportLayout()
const vertical = computed(() => !props.horizontal && layout.value.size === 'wide')
const compact = computed(() => props.compactPicker && layout.value.navigation === 'bottom')
const id = useId()
const mounted = shallowReactive(new Set<string>())
watch(() => props.activeKey, key => mounted.add(key), { immediate: true })

function tabId(key: string): string {
  return `${id}-tab-${key}`
}

function panelId(key: string): string {
  return `${id}-panel-${key}`
}

function select(key: string): void {
  if (key === props.activeKey)
    return
  emit('change', key)
  emit('update:activeKey', key)
}

function selectCompact(event: Event): void {
  if (event.target instanceof HTMLSelectElement)
    select(event.target.value)
}

function onKeydown(event: KeyboardEvent): void {
  const items = props.items
  const index = items.findIndex(item => tabId(item.key) === (event.target as HTMLElement).id)
  if (index < 0)
    return
  const rtl = event.currentTarget instanceof HTMLElement && getComputedStyle(event.currentTarget).direction === 'rtl'
  const previous = vertical.value
    ? 'ArrowUp'
    : rtl ? 'ArrowRight' : 'ArrowLeft'
  const next = vertical.value
    ? 'ArrowDown'
    : rtl ? 'ArrowLeft' : 'ArrowRight'
  const positions: Record<string, number> = {
    [previous]: (index + items.length - 1) % items.length,
    [next]: (index + 1) % items.length,
    Home: 0,
    End: items.length - 1
  }
  const item = items[positions[event.key] ?? -1]
  if (!item)
    return
  event.preventDefault()
  select(item.key)
  document.getElementById(tabId(item.key))?.focus()
}
</script>
