import { createFileRoute } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'

import { isLocalhost } from '~/config'
import { BackupManager, LocalBackups } from '~/features/backup'
import { ChurchHubCloudLink } from '~/features/church-hub-cloud'
import {
  NotSavedInCloudNote,
  SecretStoreResetNotice,
  SecretStoreStatus,
} from '~/features/secret-store'
import { SettingsLeafGuard, SettingsSection } from '~/features/settings'
import { SyncSettingsSection } from '~/features/sync'

export const Route = createFileRoute('/settings/backup')({
  component: BackupSettings,
})

/**
 * Backups, by where they go: the church's own Google Drive (its backups and
 * the library sync through it, signed in on their own) and this computer.
 * Cloud backups are on the Church Hub Cloud page, linked from the top. Only
 * the computer running Church Hub manages them.
 */
function BackupSettings() {
  const { t } = useTranslation('settings')

  if (!isLocalhost()) {
    return (
      <SettingsLeafGuard itemId="backup">
        <SettingsSection>
          <p className="text-sm text-fg-hint">
            {t('sections.backup.localhostOnly')}
          </p>
        </SettingsSection>
      </SettingsLeafGuard>
    )
  }

  return (
    <SettingsLeafGuard itemId="backup">
      <div className="flex min-h-full flex-col gap-6">
        <SecretStoreResetNotice />
        <ChurchHubCloudLink />
        <SettingsSection
          title={t('sections.backup.title')}
          description={t('sections.backup.description')}
          testId="google-drive-section"
        >
          <div className="space-y-6">
            <BackupManager />
            <NotSavedInCloudNote />
            <div className="space-y-3 border-t border-line pt-5">
              <div>
                <h3 className="text-sm font-medium text-fg">
                  {t('sections.sync.title')}
                </h3>
                <p className="mt-0.5 text-xs text-fg-hint">
                  {t('sections.sync.description')}
                </p>
              </div>
              <SyncSettingsSection />
            </div>
          </div>
        </SettingsSection>
        <SettingsSection title={t('sections.backup.local.sectionTitle')}>
          <LocalBackups />
        </SettingsSection>
        <SettingsSection
          title={t('sections.secretStore.title')}
          description={t('sections.secretStore.description')}
        >
          <SecretStoreStatus />
        </SettingsSection>
      </div>
    </SettingsLeafGuard>
  )
}
