<template>
  <div class="synra-feedback" data-tone="error" role="alert">
    <div class="row gap-2 items-start">
      <span class="i-carbon-warning-alt mt-0.5 shrink-0" aria-hidden="true" />
      <div class="stack gap-2 min-w-0">
        <strong>{{ headline }}</strong>
        <p v-if="detail" data-testid="error-detail" class="text-sm m-0 break-words">
          {{ detail }}
        </p>
        <div v-if="actions.length" data-testid="error-actions" class="synra-actions">
          <template v-for="(action, index) in actions" :key="index">
            <button v-if="to(action)" type="button" class="synra-button" @click="router.push(to(action)!)">
              {{ messages.actions[action.kind] }}
            </button>
            <button v-else-if="action.kind === 'retry'" type="button" class="synra-button" @click="emit('retry')">
              {{ messages.actions.retry }}
            </button>
            <span v-else class="text-sm">{{ messages.actions[action.kind] }}</span>
          </template>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import type { SuggestedAction } from '@synra/protocol'
import { computed } from 'vue'
import { useRouter } from 'vue-router'

import { messages } from '../messages'
import { errorSentence } from '../messages/errors'
import { detailOf } from '../messages/failure-detail'

const props = defineProps<{
  readonly code: string
  readonly actions?: readonly SuggestedAction[] | undefined
  /**
   * The kernel's own parameters for the refusal.
   *
   * Passed through rather than pre-rendered so every call site does not have to know which key the kernel used: see
   * `detailOf`. A caller that already holds a `Failure` (`pages/plugins/actions.ts`) can pass `:detail` instead.
   */
  readonly params?: unknown
  /** A `Failure`'s already-extracted explanation, when the caller has one. */
  readonly detail?: string | undefined
}>()

const emit = defineEmits<{
  retry: []
}>()

const router = useRouter()

const headline = computed(() => errorSentence(props.code))
const actions = computed<readonly SuggestedAction[]>(() => props.actions ?? [])
const detail = computed(() => props.detail ?? detailOf(props.params))

/**
 * Where an action points, when the interface has a screen for it.
 *
 * ★ All three carry the object the kernel named, and all three pages read it: `PluginsPage` opens the row for
 * `?plugin=`, `DevicesPage` opens the pairing panel for `?device=`, `SettingsPage` opens the column for `?category=`.
 * Dropping the id landed the reader on the top of a list, or on the first settings column, and left them to find what
 * the error had already named.
 *
 * `section` is the kernel's own key and is passed through unvalidated: an unknown one falls back to the first column,
 * which is what dropping it did every time.
 */
function to(action: SuggestedAction): string | undefined {
  switch (action.kind) {
    case 'openSettings': return `/settings?category=${encodeURIComponent(action.section)}`
    case 'connectDevice': return `/devices?device=${encodeURIComponent(action.deviceId)}`
    case 'installPlugin': return `/plugins?plugin=${encodeURIComponent(action.pluginId)}`
    default: return undefined
  }
}
</script>
