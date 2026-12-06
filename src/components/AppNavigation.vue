<style scoped>
.app-navigation {
  display: flex;
  flex-direction: column;
  gap: 1rem;
  min-width: 0;
  min-height: 0;
  padding: 1.125rem 0.85rem;
  overflow: auto;
  border-inline-end: 1px solid var(--synra-line);
  background: var(--synra-surface);
  user-select: none;
}

.app-navigation__brand,
.app-navigation__device {
  display: flex;
  align-items: center;
  gap: 0.65rem;
  padding: 0.45rem 0.6rem;
  min-width: 0;
}

.app-navigation__brand {
  font-size: 1.1rem;
  letter-spacing: -0.025em;
}

.app-navigation__mark {
  flex: none;
  inline-size: 1.375rem;
  block-size: 1.375rem;
}

.app-navigation__device-icon {
  display: grid;
  flex: none;
  place-items: center;
  color: var(--synra-primary-ink);
  font-size: 1.375rem;
}

.app-navigation__search {
  justify-content: start;
}

.app-navigation__links {
  display: grid;
  align-content: start;
  gap: 0.25rem;
  padding: 0;
  margin: 0;
  list-style: none;
}

.app-navigation__links li {
  min-width: 0;
}

.app-navigation__links a {
  position: relative;
  display: flex;
  align-items: center;
  gap: 0.65rem;
  min-height: 2.5rem;
  padding: 0.45rem 0.75rem;
  border-radius: var(--synra-radius-control);
  color: var(--synra-ink-dim);
  font-weight: 560;
  line-height: 1.2;
  text-decoration: none;
  overflow-wrap: anywhere;
}

.app-navigation__links a > [aria-hidden='true'] {
  flex: none;
  font-size: 1.125rem;
}

.app-navigation__links a:hover {
  background: var(--synra-raised);
  color: var(--synra-ink);
}

.app-navigation__links a[aria-current='page'] {
  background: var(--synra-selection);
  color: var(--synra-primary-ink);
  font-weight: 700;
}

.app-navigation__links a[aria-current='page']::before {
  position: absolute;
  inset: 0.65rem auto 0.65rem 0;
  width: 0.18rem;
  border-radius: var(--synra-radius-pill);
  background: currentColor;
  content: '';
}

.app-navigation__device {
  margin-block-start: auto;
  border-block-start: 1px solid var(--synra-line);
  padding-block: 0.95rem 0.3rem;
}

.app-navigation--rail :is(.app-navigation__brand, .app-navigation__search, .app-navigation__device, a) {
  justify-content: center;
}

.app-navigation--bottom {
  padding: 0.35rem 0.4rem max(0.35rem, env(safe-area-inset-bottom));
  border: 0;
  border-block-start: 1px solid var(--synra-line);
}

.app-navigation--bottom .app-navigation__links {
  grid-template-columns: repeat(4, minmax(0, 1fr));
}

.app-navigation--bottom a {
  height: 100%;
  min-height: 3rem;
  flex-direction: column;
  justify-content: center;
  gap: 0.25rem;
  padding: 0.3rem 0.15rem;
  font-size: 0.8125rem;
  text-align: center;
}

.app-navigation--bottom a[aria-current='page']::before {
  inset: 0 auto auto calc(50% - 0.375rem);
  width: 0.75rem;
  height: 0.15rem;
}

@media (any-pointer: coarse) {
  .app-navigation__links a {
    min-height: 2.75rem;
  }
}
</style>

<template>
  <nav :aria-label="messages.app.navigation" class="app-navigation" :class="{ 'app-navigation--bottom': bottom, 'app-navigation--rail': rail }">
    <div v-if="!bottom" class="app-navigation__brand">
      <img class="app-navigation__mark" src="../../src-tauri/icons/128x128.png" :alt="rail ? messages.app.name : ''">
      <strong v-if="!rail">{{ messages.app.name }}</strong>
    </div>
    <SearchEntryButton v-if="!bottom" :show-label="!rail" class="app-navigation__search" />
    <ul class="app-navigation__links">
      <li v-for="page in PAGES" :key="page.path">
        <RouterLink :to="page.path" replace :title="rail ? page.label : undefined" :aria-label="page.label">
          <span :class="page.icon" aria-hidden="true" />
          <span v-if="!rail">{{ page.label }}</span>
        </RouterLink>
      </li>
    </ul>
    <div v-if="!bottom && devices.identity" class="app-navigation__device" :title="rail ? devices.identity.displayName : undefined" :aria-label="rail ? devices.identity.displayName : undefined" :role="rail ? 'img' : undefined">
      <span class="i-carbon-laptop app-navigation__device-icon" aria-hidden="true" />
      <div v-if="!rail" class="min-w-0">
        <div class="font-semibold truncate">
          {{ devices.identity.displayName }}
        </div>
        <div class="text-sm text-ink-dim truncate">
          {{ devices.identity.platform }}
        </div>
      </div>
    </div>
  </nav>
</template>

<script setup lang="ts">
import { RouterLink } from 'vue-router'
import { PAGES } from '../app/router'
import { messages } from '../messages'
import { useDevicesStore } from '../stores/devices'
import SearchEntryButton from './SearchEntryButton.vue'

defineProps<{ rail: boolean, bottom?: boolean }>()
const devices = useDevicesStore()
</script>
