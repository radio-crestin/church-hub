import { useTranslation } from 'react-i18next'

import { SettingsSubpage } from '~/features/settings'
import { SettingsSection } from '~/features/settings/components/SettingsSection'
import { useMixingTool } from '../../agents/hooks/useMixingTool'
import { useMixingConsole } from '../../hooks/useMixingConsole'
import { BackupAudioToggle } from '../../recordings/components/BackupAudioToggle'
import { RoutingChoiceSetting } from '../../recordings/components/RoutingChoiceSetting'
import { SoundCardSetting } from '../../recordings/components/SoundCardSetting'
import { ToolError } from '../../recordings/components/ToolError'
import { useRecordingAction } from '../../recordings/hooks/useRecordingAction'
import type { RecordingSettings } from '../../recordings/types'

/**
 * Settings › Mixing › Recordings: the sound card of the mixer in use, the
 * routing choice remembered for it, and whether backups copy the audio.
 */
export function RecordingsSettingsPage() {
  const { t } = useTranslation('mixing')
  const { isConnected, canControl, canSetup } = useMixingConsole()
  const settings = useMixingTool<RecordingSettings>(
    'recordings',
    'recording_settings',
  )
  const save = useRecordingAction<{ audioInBackups: boolean }>(
    'recording_settings',
  )
  const report = settings.data
  return (
    <SettingsSubpage
      title={t('settingsPages.rail.recordings')}
      testId="mixing-settings-recordings"
    >
      <ToolError error={settings.error} />
      <SettingsSection>
        {isConnected ? (
          <div className="flex max-w-md flex-col gap-4">
            <SoundCardSetting
              current={report?.audioDevice}
              canSetup={canSetup}
            />
            {report?.mixerType === 'xair' && (
              <RoutingChoiceSetting
                prefs={report.recording?.prefs ?? null}
                canControl={canControl}
              />
            )}
          </div>
        ) : (
          <p className="text-sm text-fg-hint">
            {t('recordings.settings.connectFirst')}
          </p>
        )}
      </SettingsSection>
      <SettingsSection>
        <BackupAudioToggle
          checked={
            save.isPending
              ? save.variables.audioInBackups
              : Boolean(report?.audioInBackups)
          }
          onChange={(audioInBackups) => save.mutate({ audioInBackups })}
          disabled={!canSetup || !report || save.isPending}
        />
        <ToolError error={save.error} />
      </SettingsSection>
    </SettingsSubpage>
  )
}
