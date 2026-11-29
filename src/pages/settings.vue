<template>
  <section class="pb-4 stack gap-4 max-w-[1088px] min-w-0" data-page-width="form">
    <PageHeader :title="messages.settings.title">
      <span v-if="hasDrafts" class="text-sm text-ink-dim" role="status">{{ messages.settings.edit.unsaved }}</span>
    </PageHeader>
    <div v-if="readError" class="stack gap-2">
      <SettingsFeedback :error="readError" />
      <AButton class="self-start" :loading="loading" @click="load">
        {{ messages.actions.retry }}
      </AButton>
    </div>
    <p v-else-if="loading && (!configReady || !identity)" class="text-base text-ink-dim m-0" role="status">
      {{ messages.settings.loading }}
    </p>
    <PageTabs
      data-testid="settings-category"
      :aria-label="messages.settings.navigation"
      :active-key="category"
      :compact-picker="{ label: messages.settings.navigation, options: categoryOptions }"
      @change="selectCategory"
    >
      <ATabPane key="general" :tab="messages.settings.categories.general" force-render>
        <div class="stack gap-5 min-w-0" data-testid="settings-general">
          <SettingsGroup :title="messages.settings.preferences">
            <SettingsRow id="device-name-row" :label="messages.settings.field.name" :for-id="renaming ? 'device-name' : undefined" :stacked="renaming">
              <template v-if="renaming">
                <AInput id="device-name" v-model:value="nameDraft" :disabled="busy.name || needsRead.name" @press-enter="(event: KeyboardEvent) => { if (!event.isComposing) saveName() }" />
                <div class="row flex-wrap gap-2">
                  <AButton type="primary" :loading="busy.name" :disabled="needsRead.name || !nameDirty || !nameDraft.trim()" @click="saveName">
                    {{ nameConflict ? messages.settings.edit.overwrite : messages.settings.field.save }}
                  </AButton>
                  <AButton v-if="nameConflict" :disabled="busy.name" @click="resetName">
                    {{ messages.settings.edit.loadCurrent }}
                  </AButton>
                  <AButton :disabled="busy.name || needsRead.name" @click="cancelRename">
                    {{ messages.settings.field.cancel }}
                  </AButton>
                </div>
                <span v-if="nameConflict" class="text-warning text-sm">{{ messages.settings.edit.conflict }}</span>
              </template>
              <div v-else-if="identity" class="row gap-2 max-w-46 min-w-0 justify-end sm:max-w-full">
                <span class="text-sm text-ink-dim min-w-0 truncate" :title="identity.displayName">{{ identity.displayName }}</span>
                <AButton id="rename-device" type="text" class="shrink-0" :disabled="busy.name" @click="startRename">
                  {{ messages.settings.field.rename }}
                </AButton>
              </div>
              <template #feedback>
                <SettingsFeedback :error="errors.name" :saved="saved.name" :check-required="needsRead.name" :busy="busy.name" @check="checkName" />
              </template>
            </SettingsRow>
            <SettingsRow :label="messages.settings.language.title" for-id="interface-language">
              <ASelect id="interface-language" data-testid="language-preference" class="w-36 sm:w-52" :value="localePreference" :options="languageOptions" :loading="busy.language" :disabled="!configReady || busy.language || needsRead.language" @change="saveLanguage" />
              <template #feedback>
                <SettingsFeedback :error="errors.language" :saved="saved.language" :check-required="needsRead.language" :busy="busy.language" @check="checkSetting('language')" />
              </template>
            </SettingsRow>
            <SettingsRow :label="messages.settings.wire.show" :description="messages.settings.wire.detail">
              <ASwitch :checked="debugConsole" :aria-label="messages.settings.wire.show" :disabled="!configReady || busy.wire || needsRead.wire" :loading="busy.wire" @change="(value) => writeSetting('wire', { set: { 'ui.debugConsole': value === true } })" />
              <template #feedback>
                <SettingsFeedback :error="errors.wire" :saved="saved.wire" :check-required="needsRead.wire" :busy="busy.wire" @check="checkSetting('wire')" />
              </template>
            </SettingsRow>
            <SettingsRow :label="messages.settings.startup.launchAtLogin" :description="launchAtLoginUnavailable ? messages.settings.startup.unavailable : undefined">
              <ASwitch :checked="launchAtLogin" :aria-label="messages.settings.startup.launchAtLogin" :disabled="launchAtLoginUnavailable || busy.startup" :loading="busy.startup" @change="(value) => saveLaunchAtLogin(value === true)" />
              <template #feedback>
                <SettingsFeedback :error="errors.startup" :saved="saved.startup" />
              </template>
            </SettingsRow>
          </SettingsGroup>
          <SettingsGroup :title="messages.settings.transfers.title">
            <SettingsRow :label="messages.settings.transfers.cancelAsk">
              <ASwitch :checked="askCancel" :aria-label="messages.settings.transfers.cancelAsk" :disabled="!configReady || busy.cancel || needsRead.cancel" :loading="busy.cancel" @change="(value) => writeSetting('cancel', { set: { 'transfers.confirmCancel': value === true } })" />
              <template #feedback>
                <SettingsFeedback :error="errors.cancel" :saved="saved.cancel" :check-required="needsRead.cancel" :busy="busy.cancel" @check="checkSetting('cancel')" />
              </template>
            </SettingsRow>
            <SettingsRow :label="messages.settings.transfers.notify">
              <ASwitch :checked="notifyOnReceive" :aria-label="messages.settings.transfers.notify" :disabled="!configReady || busy.notify || needsRead.notify" :loading="busy.notify" @change="(value) => writeSetting('notify', { set: { 'transfers.notifyOnReceive': value === true } })" />
              <template #feedback>
                <SettingsFeedback :error="errors.notify" :saved="saved.notify" :check-required="needsRead.notify" :busy="busy.notify" @check="checkSetting('notify')" />
              </template>
            </SettingsRow>
          </SettingsGroup>
        </div>
      </ATabPane>
      <ATabPane key="security" :tab="messages.settings.categories.security" force-render>
        <div class="stack gap-5 min-w-0" data-testid="settings-security">
          <SettingsGroup :title="messages.settings.trusted.title">
            <p class="text-sm text-ink-dim m-0 py-3">
              {{ messages.settings.trusted.detail }}
            </p>
            <p v-if="configReady && !trusted.length" class="text-base text-ink-dim m-0 py-3">
              {{ messages.settings.trusted.empty }}
            </p>
            <SettingsRow v-for="device in trusted" :key="device.id" :label="device.name">
              <AButton :disabled="!configReady || busy.trusted || needsRead.trusted" :loading="busy.trusted && removingId === device.id" @click="forgetTrusted(device.id)">
                {{ messages.settings.trusted.remove }}
              </AButton>
            </SettingsRow>
            <SettingsFeedback :error="errors.trusted" :saved="saved.trusted" :check-required="needsRead.trusted" :busy="busy.trusted" @check="checkSetting('trusted')" />
          </SettingsGroup>
        </div>
      </ATabPane>
      <ATabPane key="plugins" :tab="messages.settings.categories.plugins + (pluginDrafts ? ' •' : '')" force-render>
        <div class="stack gap-5 min-w-0" data-testid="settings-plugins">
          <SettingsGroup :title="messages.settings.registry.title">
            <div class="py-3 stack gap-3 min-w-0">
              <div v-for="(url, index) in registryUrls" :key="index" class="row gap-2 min-w-0 items-start">
                <div class="flex-1 min-w-0">
                  <label :for="`registry-${index}`" class="text-sm text-ink-dim mb-1 block">{{ messages.settings.registry.source(index + 1) }}</label>
                  <AInput :id="`registry-${index}`" :value="url" :disabled="!configReady || busy.registry || needsRead.registry" :placeholder="messages.settings.registry.placeholder" allow-clear @update:value="(value: string) => updateRegistry(index, value)" @press-enter="(event: KeyboardEvent) => { if (!event.isComposing) saveRegistryFromPage() }" />
                </div>
                <AButton v-if="registryUrls.length > 1" class="mt-5" :disabled="busy.registry || needsRead.registry" :aria-label="messages.settings.registry.removeSource(index + 1)" @click="registryUrls = registryUrls.filter((_, at) => at !== index)">
                  {{ messages.settings.registry.remove }}
                </AButton>
              </div>
              <HelpText>{{ messages.settings.registry.detail }}</HelpText>
              <span v-if="registryConflict" class="text-warning text-sm">{{ messages.settings.edit.conflict }}</span>
              <div class="row flex-wrap gap-2">
                <AButton :disabled="!configReady || busy.registry || needsRead.registry" @click="registryUrls = [...registryUrls, '']">
                  {{ messages.settings.registry.add }}
                </AButton>
                <AButton type="primary" data-testid="save-registry" :loading="busy.registry" :disabled="!configReady || !registryDirty || needsRead.registry" @click="saveRegistryFromPage">
                  {{ registryConflict ? messages.settings.edit.overwrite : returnsToDiscovery ? messages.settings.registry.saveAndReturn : messages.settings.registry.save }}
                </AButton>
                <AButton v-if="registryDirty" :disabled="busy.registry || needsRead.registry" @click="resetRegistry">
                  {{ registryConflict ? messages.settings.edit.loadCurrent : messages.settings.field.cancel }}
                </AButton>
              </div>
              <SettingsFeedback :error="errors.registry" :saved="saved.registry" :check-required="needsRead.registry" :busy="busy.registry" @check="checkSetting('registry')" />
            </div>
          </SettingsGroup>
          <SettingsGroup :title="messages.settings.updates.title">
            <SettingsRow :label="messages.settings.updates.policy" for-id="plugin-update-policy" :description="messages.settings.updates.detail" stacked>
              <ASelect id="plugin-update-policy" data-testid="plugin-update-policy" class="w-full" :value="updatePolicy" :loading="busy.policy" :disabled="!configReady || busy.policy || needsRead.policy" :options="updatePolicyOptions" @change="saveUpdatePolicy" />
              <template #feedback>
                <SettingsFeedback :error="errors.policy" :saved="saved.policy" :check-required="needsRead.policy" :busy="busy.policy" @check="checkSetting('policy')" />
              </template>
            </SettingsRow>
          </SettingsGroup>
          <SettingsGroup :title="messages.settings.audit.title">
            <SettingsRow :label="messages.settings.audit.days" for-id="retention-days" :description="messages.settings.audit.detail" stacked>
              <div class="row flex-wrap gap-2">
                <AInputNumber id="retention-days" :value="retentionDays" :disabled="!configReady || busy.retention || needsRead.retention" :min="1" :max="3650" :precision="0" @update:value="(value) => retentionDays = typeof value === 'number' ? value : 1" />
                <AButton :loading="busy.retention" :disabled="!configReady || !retentionDirty || needsRead.retention" @click="saveRetention">
                  {{ retentionConflict ? messages.settings.edit.overwrite : messages.settings.field.save }}
                </AButton>
                <AButton v-if="retentionDirty" :disabled="busy.retention || needsRead.retention" @click="resetRetention">
                  {{ retentionConflict ? messages.settings.edit.loadCurrent : messages.settings.field.cancel }}
                </AButton>
              </div>
              <span v-if="retentionConflict" class="text-warning text-sm">{{ messages.settings.edit.conflict }}</span>
              <template #feedback>
                <SettingsFeedback :error="errors.retention" :saved="saved.retention" :check-required="needsRead.retention" :busy="busy.retention" @check="checkSetting('retention')" />
              </template>
            </SettingsRow>
          </SettingsGroup>
        </div>
      </ATabPane>
      <ATabPane key="diagnostics" :tab="messages.settings.categories.diagnostics">
        <SettingsDiagnostics :active="category === 'diagnostics'" />
      </ATabPane>
      <ATabPane key="about" :tab="messages.settings.categories.about" force-render>
        <div class="stack gap-5 min-w-0" data-testid="settings-about">
          <SettingsGroup title="Synra">
            <SettingsRow :label="messages.settings.field.platform">
              <span class="text-base">{{ identity?.platform }}</span>
            </SettingsRow>
            <SettingsRow :label="messages.settings.field.deviceId" stacked>
              <span class="text-sm text-ink-dim font-mono max-w-full break-all">{{ identity?.deviceId }}</span>
            </SettingsRow>
            <SettingsRow :label="messages.settings.preference.theme">
              <span class="text-base text-ink-dim">{{ messages.settings.themeFixed }}</span>
            </SettingsRow>
          </SettingsGroup>
          <SettingsGroup :title="messages.settings.field.version">
            <div class="py-3 row gap-2 min-w-0 whitespace-nowrap">
              <span class="text-base font-medium shrink-0">{{ messages.settings.field.frontend }}</span>
              <span class="text-base text-ink-dim shrink-0" aria-hidden="true">-</span>
              <span class="text-base font-mono min-w-0 truncate">v{{ buildStamp.version }}({{ buildStamp.shortHash || '—' }})</span>
            </div>
            <div class="py-3 row gap-2 min-w-0 whitespace-nowrap">
              <span class="text-base font-medium shrink-0">{{ messages.settings.field.core }}</span>
              <span class="text-base text-ink-dim shrink-0" aria-hidden="true">-</span>
              <span class="text-base font-mono min-w-0 truncate" :title="coreBuildStamp.hash || undefined">v{{ coreBuildStamp.version }}({{ coreBuildStamp.shortHash || '—' }})</span>
            </div>
          </SettingsGroup>
        </div>
      </ATabPane>
    </PageTabs>
    <AppDialog :open="leaveVisible" :title="messages.settings.edit.leaveTitle" :closable="!anyBusy" :mask-closable="!anyBusy" :keyboard="!anyBusy" @cancel="closeLeave" @closed="finishLeaveClose">
      <p>{{ messages.settings.edit.leaveDetail }}</p>
      <template #footer="{ isDrawer }">
        <AButton v-if="!isDrawer" :disabled="anyBusy" @click="closeLeave">
          {{ messages.settings.edit.stay }}
        </AButton>
        <AButton :disabled="anyBusy" @click="confirmLeave">
          {{ messages.settings.edit.discard }}
        </AButton>
        <AButton type="primary" :loading="anyBusy" @click="saveAndLeave">
          {{ messages.settings.edit.saveAll }}
        </AButton>
      </template>
    </AppDialog>
  </section>
</template>

<script setup lang="ts">
import { Button as AButton, Input as AInput, InputNumber as AInputNumber, Select as ASelect, Switch as ASwitch, TabPane as ATabPane } from 'ant-design-vue'
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { localePreference } from '../app/locale'
import { buildStamp, coreBuildStamp } from '../auto-generated/build-stamp'
import AppDialog from '../components/AppDialog.vue'
import HelpText from '../components/HelpText.vue'
import PageHeader from '../components/PageHeader.vue'
import PageTabs from '../components/PageTabs.vue'
import SettingsDiagnostics from '../components/settings/SettingsDiagnostics.vue'
import SettingsFeedback from '../components/settings/SettingsFeedback.vue'
import SettingsGroup from '../components/settings/SettingsGroup.vue'
import SettingsRow from '../components/settings/SettingsRow.vue'
import { useSettingsPage } from '../composables/use-settings-page'
import { messages } from '../messages'

const { category, selectCategory, identity, readError, loading, renaming, startRename, cancelRename, checkName, saveName, askCancel, debugConsole, notifyOnReceive, languageOptions, updatePolicyOptions, updatePolicy, saveLanguage, saveUpdatePolicy, updateRegistry, saveRegistry, saveRetention, trusted, removingId, forgetTrusted, launchAtLogin, launchAtLoginUnavailable, saveLaunchAtLogin, pluginDrafts, hasDrafts, closeLeave, confirmLeave, finishLeaveClose, saveAndLeave, load, errors, busy, saved, needsRead, anyBusy, configReady, checkSetting, writeSetting, nameDraft, nameDirty, nameConflict, registryUrls, registryDirty, registryConflict, retentionDays, retentionDirty, retentionConflict, resetName, resetRegistry, resetRetention, leaveVisible } = useSettingsPage()
const route = useRoute()
const router = useRouter()
const categoryOptions = computed(() => Object.entries(messages.settings.categories).map(([value, label]) => ({
  value,
  label: value === 'plugins' && pluginDrafts.value
    ? `${label} •`
    : label
})))
const returnsToDiscovery = computed(() => route.query.from === 'discover' && registryUrls.value.some(url => url.trim()))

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
