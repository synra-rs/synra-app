<template>
  <section class="pb-6 stack gap-5 max-w-4xl min-w-0" data-page-width="form">
    <PageHeader :title="messages.settings.title">
      <span v-if="hasDrafts" class="synra-pill" data-tone="warning" role="status">{{ messages.settings.edit.unsaved }}</span>
    </PageHeader>
    <div v-if="readError" class="stack gap-2">
      <SettingsFeedback :error="readError" />
      <button type="button" class="synra-button self-start" :aria-busy="loading" :disabled="loading" @click="load">
        {{ messages.actions.retry }}
      </button>
    </div>
    <p v-else-if="loading && (!configReady || !identity)" class="text-base text-ink-dim m-0" role="status">
      {{ messages.settings.loading }}
    </p>
    <PageTabs
      data-testid="settings-category"
      :label="messages.settings.navigation"
      :items="categoryItems"
      :active-key="category"
      :compact-picker="{ label: messages.settings.navigation }"
      @change="selectCategory"
    >
      <template #general>
        <div class="stack gap-5 min-w-0" data-testid="settings-general">
          <SettingsGroup :title="messages.settings.preferences">
            <SettingsRow id="device-name-row" :label="messages.settings.field.name" :for-id="renaming ? 'device-name' : undefined" :stacked="renaming">
              <template v-if="renaming">
                <input id="device-name" v-model="nameDraft" class="synra-input w-full" :disabled="busy.name || needsRead.name" @keydown.enter="event => { if (!isComposing(event)) saveName() }">
                <div class="row flex-wrap gap-2">
                  <button type="button" data-variant="primary" class="synra-button" :aria-busy="busy.name" :disabled="(needsRead.name || !nameDirty || !nameDraft.trim()) || (busy.name)" @click="saveName">
                    {{ nameConflict ? messages.settings.edit.overwrite : messages.settings.field.save }}
                  </button>
                  <button v-if="nameConflict" type="button" class="synra-button" :disabled="busy.name" @click="resetName">
                    {{ messages.settings.edit.loadCurrent }}
                  </button>
                  <button type="button" class="synra-button" :disabled="busy.name || needsRead.name" @click="cancelRename">
                    {{ messages.settings.field.cancel }}
                  </button>
                </div>
                <span v-if="nameConflict" class="text-sm text-warn" role="status">{{ messages.settings.edit.conflict }}</span>
              </template>
              <div v-else-if="identity" class="row flex-wrap gap-2 min-w-0 justify-end">
                <span class="text-sm text-ink-dim min-w-0 break-words">{{ identity.displayName }}</span>
                <button id="rename-device" type="button" data-variant="quiet" class="synra-button shrink-0" :disabled="busy.name" @click="startRename">
                  {{ messages.settings.field.rename }}
                </button>
              </div>
              <template #feedback>
                <SettingsFeedback :error="errors.name" :saved="saved.name" :check-required="needsRead.name" :busy="busy.name" @check="checkName" />
              </template>
            </SettingsRow>
            <SettingsRow :label="messages.settings.language.title" for-id="interface-language">
              <select id="interface-language" data-testid="language-preference" class="synra-input max-w-full" :value="localePreference" :aria-busy="busy.language" :disabled="!configReady || busy.language || needsRead.language" @change="saveChoice($event, localePreference, saveLanguage)">
                <option v-for="option in languageOptions" :key="option.value" :value="option.value">
                  {{ option.label }}
                </option>
              </select>
              <template #feedback>
                <SettingsFeedback :error="errors.language" :saved="saved.language" :check-required="needsRead.language" :busy="busy.language" @check="checkSetting('language')" />
              </template>
            </SettingsRow>
            <SettingsRow :label="messages.settings.wire.show" :description="messages.settings.wire.detail">
              <ControlledSwitch :checked="debugConsole" :label="messages.settings.wire.show" :disabled="!configReady || needsRead.wire" :busy="busy.wire" @change="(value) => writeSetting('wire', { set: { 'ui.debugConsole': value } })" />
              <template #feedback>
                <SettingsFeedback :error="errors.wire" :saved="saved.wire" :check-required="needsRead.wire" :busy="busy.wire" @check="checkSetting('wire')" />
              </template>
            </SettingsRow>
            <SettingsRow :label="messages.settings.startup.launchAtLogin" :description="launchAtLoginUnavailable ? messages.settings.startup.unavailable : undefined">
              <ControlledSwitch :checked="launchAtLogin" :label="messages.settings.startup.launchAtLogin" :disabled="launchAtLoginUnavailable" :busy="busy.startup" @change="(value) => saveLaunchAtLogin(value)" />
              <template #feedback>
                <SettingsFeedback :error="errors.startup" :saved="saved.startup" />
              </template>
            </SettingsRow>
          </SettingsGroup>
          <SettingsGroup :title="messages.settings.transfers.title">
            <SettingsRow :label="messages.settings.transfers.cancelAsk">
              <ControlledSwitch :checked="askCancel" :label="messages.settings.transfers.cancelAsk" :disabled="!configReady || needsRead.cancel" :busy="busy.cancel" @change="(value) => writeSetting('cancel', { set: { 'transfers.confirmCancel': value } })" />
              <template #feedback>
                <SettingsFeedback :error="errors.cancel" :saved="saved.cancel" :check-required="needsRead.cancel" :busy="busy.cancel" @check="checkSetting('cancel')" />
              </template>
            </SettingsRow>
            <SettingsRow :label="messages.settings.transfers.notify">
              <ControlledSwitch :checked="notifyOnReceive" :label="messages.settings.transfers.notify" :disabled="!configReady || needsRead.notify" :busy="busy.notify" @change="(value) => writeSetting('notify', { set: { 'transfers.notifyOnReceive': value } })" />
              <template #feedback>
                <SettingsFeedback :error="errors.notify" :saved="saved.notify" :check-required="needsRead.notify" :busy="busy.notify" @check="checkSetting('notify')" />
              </template>
            </SettingsRow>
          </SettingsGroup>
        </div>
      </template>
      <template #security>
        <div class="stack gap-5 min-w-0" data-testid="settings-security">
          <SettingsGroup :title="messages.settings.trusted.title">
            <p class="text-sm text-ink-dim m-0 py-3">
              {{ messages.settings.trusted.detail }}
            </p>
            <p v-if="configReady && !trusted.length" class="text-base text-ink-dim m-0 py-3">
              {{ messages.settings.trusted.empty }}
            </p>
            <SettingsRow v-for="device in trusted" :key="device.id" :label="device.name">
              <button type="button" class="synra-button" :disabled="(!configReady || busy.trusted || needsRead.trusted) || (busy.trusted && removingId === device.id)" :aria-busy="busy.trusted && removingId === device.id" @click="forgetTrusted(device.id)">
                {{ messages.settings.trusted.remove }}
              </button>
            </SettingsRow>
            <SettingsFeedback :error="errors.trusted" :saved="saved.trusted" :check-required="needsRead.trusted" :busy="busy.trusted" @check="checkSetting('trusted')" />
          </SettingsGroup>
        </div>
      </template>
      <template #plugins>
        <div class="stack gap-5 min-w-0" data-testid="settings-plugins">
          <SettingsGroup :title="messages.settings.registry.title">
            <div class="py-3 stack gap-3 min-w-0">
              <div v-for="(url, index) in registryUrls" :key="index" class="row gap-2 min-w-0 items-start">
                <div class="flex-1 min-w-0">
                  <label :for="`registry-${index}`" class="text-sm text-ink-dim mb-1 block">{{ messages.settings.registry.source(index + 1) }}</label>
                  <input :id="`registry-${index}`" class="synra-input w-full" inputmode="url" spellcheck="false" autocapitalize="none" :value="url" :disabled="!configReady || busy.registry || needsRead.registry" :placeholder="messages.settings.registry.placeholder" @input="event => updateRegistry(index, (event.target as HTMLInputElement).value)" @keydown.enter="event => { if (!isComposing(event)) saveRegistryFromPage() }">
                </div>
                <button v-if="registryUrls.length > 1" type="button" class="synra-button mt-5" :disabled="busy.registry || needsRead.registry" :aria-label="messages.settings.registry.removeSource(index + 1)" @click="registryUrls = registryUrls.filter((_, at) => at !== index)">
                  {{ messages.settings.registry.remove }}
                </button>
              </div>
              <HelpText>{{ messages.settings.registry.detail }}</HelpText>
              <span v-if="registryConflict" class="text-warning text-sm">{{ messages.settings.edit.conflict }}</span>
              <div class="row flex-wrap gap-2">
                <button type="button" class="synra-button" :disabled="!configReady || busy.registry || needsRead.registry" @click="registryUrls = [...registryUrls, '']">
                  {{ messages.settings.registry.add }}
                </button>
                <button type="button" data-variant="primary" class="synra-button" data-testid="save-registry" :aria-busy="busy.registry" :disabled="(!configReady || !registryDirty || needsRead.registry) || (busy.registry)" @click="saveRegistryFromPage">
                  {{ registryConflict ? messages.settings.edit.overwrite : returnsToDiscovery ? messages.settings.registry.saveAndReturn : messages.settings.registry.save }}
                </button>
                <button v-if="registryDirty" type="button" class="synra-button" :disabled="busy.registry || needsRead.registry" @click="resetRegistry">
                  {{ registryConflict ? messages.settings.edit.loadCurrent : messages.settings.field.cancel }}
                </button>
              </div>
              <SettingsFeedback :error="errors.registry" :saved="saved.registry" :check-required="needsRead.registry" :busy="busy.registry" @check="checkSetting('registry')" />
            </div>
          </SettingsGroup>
          <SettingsGroup :title="messages.settings.updates.title">
            <SettingsRow :label="messages.settings.updates.policy" for-id="plugin-update-policy" :description="messages.settings.updates.detail" stacked>
              <select id="plugin-update-policy" data-testid="plugin-update-policy" class="synra-input max-w-full" :value="updatePolicy" :aria-busy="busy.policy" :disabled="!configReady || busy.policy || needsRead.policy" @change="saveChoice($event, updatePolicy, saveUpdatePolicy)">
                <option v-for="option in updatePolicyOptions" :key="option.value" :value="option.value">
                  {{ option.label }}
                </option>
              </select>
              <template #feedback>
                <SettingsFeedback :error="errors.policy" :saved="saved.policy" :check-required="needsRead.policy" :busy="busy.policy" @check="checkSetting('policy')" />
              </template>
            </SettingsRow>
          </SettingsGroup>
          <SettingsGroup :title="messages.settings.audit.title">
            <SettingsRow :label="messages.settings.audit.days" for-id="retention-days" :description="messages.settings.audit.detail" stacked>
              <div class="row flex-wrap gap-2">
                <input id="retention-days" class="synra-input max-w-24" type="number" :value="retentionDays" :disabled="!configReady || busy.retention || needsRead.retention" min="1" max="3650" step="1" @change="event => retentionDays = (event.target as HTMLInputElement).valueAsNumber || 1">
                <button type="button" class="synra-button" :aria-busy="busy.retention" :disabled="(!configReady || !retentionDirty || needsRead.retention) || (busy.retention)" @click="saveRetention">
                  {{ retentionConflict ? messages.settings.edit.overwrite : messages.settings.field.save }}
                </button>
                <button v-if="retentionDirty" type="button" class="synra-button" :disabled="busy.retention || needsRead.retention" @click="resetRetention">
                  {{ retentionConflict ? messages.settings.edit.loadCurrent : messages.settings.field.cancel }}
                </button>
              </div>
              <span v-if="retentionConflict" class="text-warning text-sm">{{ messages.settings.edit.conflict }}</span>
              <template #feedback>
                <SettingsFeedback :error="errors.retention" :saved="saved.retention" :check-required="needsRead.retention" :busy="busy.retention" @check="checkSetting('retention')" />
              </template>
            </SettingsRow>
          </SettingsGroup>
        </div>
      </template>
      <template #diagnostics>
        <SettingsDiagnostics :active="category === 'diagnostics'" />
      </template>
      <template #about>
        <div class="stack gap-5 min-w-0" data-testid="settings-about">
          <SettingsGroup title="Synra">
            <SettingsRow :label="messages.settings.field.platform">
              <span class="text-base">{{ identity?.platform }}</span>
            </SettingsRow>
            <SettingsRow :label="messages.settings.field.deviceId" stacked>
              <span class="text-sm text-ink-dim font-mono max-w-full break-all">{{ identity?.deviceId }}</span>
            </SettingsRow>
          </SettingsGroup>
          <SettingsGroup :title="messages.settings.field.version">
            <SettingsRow :label="messages.settings.field.frontend">
              <span class="text-sm font-mono break-all">v{{ buildStamp.version }}({{ buildStamp.shortHash || '—' }})</span>
            </SettingsRow>
            <SettingsRow :label="messages.settings.field.core">
              <span class="text-sm font-mono break-all" :title="coreBuildStamp.hash || undefined">v{{ coreBuildStamp.version }}({{ coreBuildStamp.shortHash || '—' }})</span>
            </SettingsRow>
          </SettingsGroup>
        </div>
      </template>
    </PageTabs>
    <AppDialog :open="leaveVisible" :title="messages.settings.edit.leaveTitle" :closable="!anyBusy" :mask-closable="!anyBusy" :keyboard="!anyBusy" @cancel="closeLeave" @closed="finishLeaveClose">
      <p>{{ messages.settings.edit.leaveDetail }}</p>
      <template #footer>
        <button type="button" class="synra-button" :disabled="anyBusy" @click="closeLeave">
          {{ messages.settings.edit.stay }}
        </button>
        <button type="button" class="synra-button" data-variant="danger" :disabled="anyBusy" @click="confirmLeave">
          {{ messages.settings.edit.discard }}
        </button>
        <button type="button" data-variant="primary" class="synra-button" :aria-busy="anyBusy" :disabled="anyBusy" @click="saveAndLeave">
          {{ messages.settings.edit.saveAll }}
        </button>
      </template>
    </AppDialog>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { localePreference } from '../app/locale'
import { buildStamp, coreBuildStamp } from '../auto-generated/build-stamp'
import AppDialog from '../components/AppDialog.vue'
import ControlledSwitch from '../components/ControlledSwitch.vue'
import HelpText from '../components/HelpText.vue'
import PageHeader from '../components/PageHeader.vue'
import PageTabs from '../components/PageTabs.vue'
import SettingsDiagnostics from '../components/settings/SettingsDiagnostics.vue'
import SettingsFeedback from '../components/settings/SettingsFeedback.vue'
import SettingsGroup from '../components/settings/SettingsGroup.vue'
import SettingsRow from '../components/settings/SettingsRow.vue'
import { useSettingsPage } from '../composables/use-settings-page'
import { messages } from '../messages'
import { isComposing } from '../utils/keyboard'

const { category, selectCategory, identity, readError, loading, renaming, startRename, cancelRename, checkName, saveName, askCancel, debugConsole, notifyOnReceive, languageOptions, updatePolicyOptions, updatePolicy, saveLanguage, saveUpdatePolicy, updateRegistry, saveRegistry, saveRetention, trusted, removingId, forgetTrusted, launchAtLogin, launchAtLoginUnavailable, saveLaunchAtLogin, hasDrafts, closeLeave, confirmLeave, finishLeaveClose, saveAndLeave, load, errors, busy, saved, needsRead, anyBusy, configReady, checkSetting, writeSetting, nameDraft, nameDirty, nameConflict, registryUrls, registryDirty, registryConflict, retentionDays, retentionDirty, retentionConflict, resetName, resetRegistry, resetRetention, leaveVisible } = useSettingsPage()
const route = useRoute()
const router = useRouter()
const categoryItems = computed(() => Object.entries(messages.settings.categories).map(([key, label]) => ({ key, label })))
const returnsToDiscovery = computed(() => route.query.from === 'discover' && registryUrls.value.some(url => url.trim()))

function saveChoice(event: Event, current: string, save: (value: string) => Promise<void>): void {
  const control = event.target as HTMLSelectElement
  const next = control.value
  control.value = current
  void save(next)
}

async function saveRegistryFromPage(): Promise<void> {
  if (!await saveRegistry() || !returnsToDiscovery.value)
    return
  const q = typeof route.query.q === 'string'
    ? route.query.q
    : undefined
  await router.replace({
    path: '/plugins',
    query: { category: 'discover', q }
  })
}
</script>
