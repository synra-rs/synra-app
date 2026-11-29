import type { useSettingsWrites } from './writes'
import { computed, nextTick, ref } from 'vue'
import { kernel } from '../../app/kernel'
import { useSettingsDraft } from '../../components/settings/use-settings-draft'
import { useDevicesStore } from '../../stores/devices'

export function useDeviceName(
  writes: Pick<ReturnType<typeof useSettingsWrites>, 'busy' | 'errors' | 'needsRead' | 'saved'>,
  isDisposed: () => boolean,
  isVisible: () => boolean
) {
  const devices = useDevicesStore()
  const { busy, errors, needsRead, saved } = writes
  const identity = computed(() => devices.identity)
  const { value: nameDraft, dirty: nameDirty, conflict: nameConflict, reset: resetName } = useSettingsDraft(() => identity.value?.displayName ?? '')
  const renaming = ref(false)

  function nameEditorHasFocus(): boolean {
    return document.getElementById('device-name-row')?.contains(document.activeElement) ?? false
  }

  function restoreRenameFocus(): void {
    void nextTick(() => {
      if (!isDisposed() && isVisible() && (nameEditorHasFocus() || document.activeElement === document.body))
        document.getElementById('rename-device')?.focus()
    })
  }

  function startRename(): void {
    resetName()
    renaming.value = true
    errors.name = undefined
    saved.name = false
    void nextTick(() => document.getElementById('device-name')?.focus())
  }

  function cancelRename(): void {
    if (nameEditorHasFocus())
      restoreRenameFocus()
    resetName()
    renaming.value = false
    errors.name = undefined
  }

  async function readSavedName(): Promise<boolean> {
    const answer = await devices.readIdentity(kernel)
    if (isDisposed())
      return false
    if (!answer.ok) {
      errors.name = answer.error
      return false
    }
    needsRead.name = false
    errors.name = undefined
    saved.name = true
    resetName()
    renaming.value = false
    return true
  }

  async function checkName(): Promise<boolean> {
    const restoreFocus = nameEditorHasFocus()
    const confirmed = await readSavedName()
    if (confirmed && restoreFocus)
      restoreRenameFocus()
    return confirmed
  }

  async function saveName(): Promise<boolean> {
    if (busy.name)
      return false
    const restoreFocus = nameEditorHasFocus()
    busy.name = true
    errors.name = undefined
    try {
      if (needsRead.name)
        return await readSavedName()
      if (!nameDirty.value || !nameDraft.value.trim())
        return !nameDirty.value
      const answer = await kernel.call<null>('identity_set_display_name', { name: nameDraft.value })
      if (isDisposed())
        return false
      if (!answer.ok) {
        errors.name = answer.error
        return false
      }
      needsRead.name = true
      return await readSavedName()
    }
    finally {
      busy.name = false
      if (!renaming.value && restoreFocus)
        restoreRenameFocus()
    }
  }

  return {
    identity,
    nameDraft,
    nameDirty,
    nameConflict,
    resetName,
    renaming,
    startRename,
    cancelRename,
    checkName,
    saveName
  }
}
