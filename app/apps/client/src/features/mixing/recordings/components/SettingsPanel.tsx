import { useTranslation } from 'react-i18next'

import { BackupAudioToggle } from './BackupAudioToggle'
import { InlinePanel } from './InlinePanel'
import { RoutingChoiceSetting } from './RoutingChoiceSetting'
import { SoundCardSetting } from './SoundCardSetting'
import { ToolError } from './ToolError'
import { useMixingTool } from '../../agents/hooks/useMixingTool'
import { useRecordingAction } from '../hooks/useRecordingAction'
import type { RecordingSettings } from '../types'

interface SettingsPanelProps {
  isConnected: boolean
  canControl: boolean
  canSetup: boolean
  onClose: () => void
}

/**
 * Recording settings: the console's sound card, the routing choice
 * remembered for it, and whether backups copy the recordings' audio.
 */
export function SettingsPanel({
  isConnected,
  canControl,
  canSetup,
  onClose,
}: SettingsPanelProps) {
  const { t } = useTranslation('mixing')
  const settings = useMixingTool<RecordingSettings>(
    'recordings',
    'recording_settings',
  )
  const save = useRecordingAction<{ audioInBackups: boolean }>(
    'recording_settings',
  )
  const report = settings.data
  return (
    <InlinePanel
      title={t('recordings.settings.title')}
      onClose={onClose}
      testId="mixing-recordings-settings-panel"
    >
      <ToolError error={settings.error} />
      {isConnected ? (
        <>
          <SoundCardSetting
            current={report?.recording?.audioInterface}
            canSetup={canSetup}
          />
          {report?.mixerType === 'xair' && (
            <RoutingChoiceSetting
              prefs={report.recording?.prefs ?? null}
              canControl={canControl}
            />
          )}
        </>
      ) : (
        <p className="text-sm text-fg-hint">
          {t('recordings.settings.connectFirst')}
        </p>
      )}
      <div className="border-t border-line pt-2">
        <BackupAudioToggle
          checked={
            save.isPending
              ? save.variables.audioInBackups
              : Boolean(report?.audioInBackups)
          }
          disabled={!canSetup || !report || save.isPending}
          onChange={(audioInBackups) => save.mutate({ audioInBackups })}
        />
        <ToolError error={save.error} />
      </div>
    </InlinePanel>
  )
}
