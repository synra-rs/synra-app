<template>
  <AppDialog :open="visible" :width="580" :title="messages.plugins.workflow.localInstall" :closable="!installing && !choosing" :mask-closable="!installing && !choosing" :keyboard="!installing && !choosing" @cancel="close" @closed="finishClose">
    <div class="stack gap-4">
      <p class="text-base text-ink-dim m-0">
        {{ android ? messages.plugins.workflow.androidHelp : messages.plugins.workflow.localHelp }}
      </p>
      <div class="row flex-wrap gap-2">
        <button type="button" class="synra-button" :aria-busy="choosing" :disabled="(installing) || (choosing)" @click="choose(false)">
          {{ messages.plugins.choosePackage }}
        </button>
        <button v-if="!android" type="button" class="synra-button" :aria-busy="choosing" :disabled="(installing) || (choosing)" @click="choose(true)">
          {{ messages.plugins.chooseDirectory }}
        </button>
      </div>
      <p v-if="android && path.startsWith('content://')" role="status" class="text-base m-0">
        {{ messages.plugins.workflow.packageSelected }}
      </p>
      <div v-else class="stack gap-1">
        <label :for="pathId" class="text-sm text-ink-dim">{{ messages.plugins.workflow.manualPath }}</label>
        <input :id="pathId" v-model="path" class="synra-input" :placeholder="messages.plugins.installPath" :disabled="installing || choosing" spellcheck="false" autocapitalize="none" @keydown="guardCompositionEscape" @keydown.enter="submit">
      </div>
      <ErrorNotice v-if="error" :code="error.code" :detail="error.detail" :actions="error.actions?.filter(action => action.kind !== 'retry')" />
    </div>
    <template #footer>
      <button type="button" class="synra-button" :disabled="installing || choosing" @click="close">
        {{ messages.plugins.workflow.cancel }}
      </button>
      <button type="button" data-variant="primary" class="synra-button" :aria-busy="installing" :disabled="(!path.trim() || choosing) || (installing)" data-testid="install-submit" @click="install">
        {{ messages.plugins.installAction }}
      </button>
    </template>
  </AppDialog>
</template>

<script setup lang="ts">
import type { InstallReport } from '@synra/protocol'
import type { Failure } from '../../features/plugins/actions'
import { computed, inject, onScopeDispose, ref, useId } from 'vue'
import { hostEnvironmentKey } from '../../app/host-environment'
import { kernel } from '../../app/kernel'
import { useAnimatedDialog } from '../../composables/use-animated-dialog'
import { installFrom } from '../../features/plugins/actions'
import { messages } from '../../messages'
import { guardCompositionEscape, isComposing } from '../../utils/keyboard'
import AppDialog from '../AppDialog.vue'
import ErrorNotice from '../ErrorNotice.vue'

const emit = defineEmits<{ close: [], installed: [report: InstallReport] }>()
const environment = inject(hostEnvironmentKey, undefined)
const android = computed(() => environment?.value?.kind === 'mobile' && environment.value.platform === 'android')
const path = ref('')
const pathId = useId()
const choosing = ref(false)
const installing = ref(false)
const error = ref<Failure>()
const { visible, close, leave, finishClose } = useAnimatedDialog(40, () => emit('close'), {
  canClose: () => !installing.value && !choosing.value
})
let alive = true
onScopeDispose(() => alive = false)
async function choose(directory: boolean): Promise<void> {
  if (choosing.value || installing.value)
    return
  choosing.value = true
  error.value = undefined
  try {
    const { open } = await import('@tauri-apps/plugin-dialog')
    const selected = await open({
      directory,
      multiple: false,
      title: directory ? messages.plugins.chooseDirectory : messages.plugins.choosePackage,
      ...(!directory
        ? {
            filters: [
              {
                name: 'Synra',
                extensions: ['synra']
              }
            ]
          }
        : {})
    })
    if (alive && typeof selected === 'string')
      path.value = selected
  }
  catch {
    if (alive)
      error.value = { code: 'internal', message: 'error.internal' }
  }
  finally {
    choosing.value = false
  }
}
function submit(event: KeyboardEvent): void {
  if (!isComposing(event))
    void install()
}
async function install(): Promise<void> {
  if (!path.value.trim() || installing.value || choosing.value)
    return
  installing.value = true
  error.value = undefined
  try {
    const answer = await installFrom(kernel, path.value.trim())
    if (!alive)
      return
    if (answer.ok)
      leave(() => emit('installed', answer.value))
    else
      error.value = answer.failure
  }
  finally {
    installing.value = false
  }
}
</script>
