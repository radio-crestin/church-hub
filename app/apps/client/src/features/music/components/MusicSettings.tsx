import { useId } from 'react'
import { useTranslation } from 'react-i18next'

import { SettingsSection } from '~/features/settings'
import { Select } from '~/ui/select'
import { SwitchRow } from '~/ui/switch/SwitchRow'
import { useServerAudioPlayer } from '../hooks'

/** The fades Stop offers, in seconds; 0 stops the music at once. */
const STOP_FADES = [0, 1, 2, 3, 5, 8, 10, 15]

/**
 * How the church computer's player stops, and where its volume starts. They
 * are the player's own, so every device shows and changes the same ones.
 */
export function MusicSettings() {
  const { t } = useTranslation('music')
  const { state, isConnected, setSettings, setStartAtZeroVolume } =
    useServerAudioPlayer()
  const fadeId = useId()
  // Nothing is known, or can be changed, until the player has answered.
  const disabled = !isConnected || state.updatedAt === 0

  return (
    <SettingsSection title={t('settings.title')} testId="music-settings">
      <div className="divide-y divide-line">
        <div className="flex flex-col gap-2 py-2 sm:flex-row sm:items-start sm:justify-between sm:gap-3">
          <div className="min-w-0">
            <label
              htmlFor={fadeId}
              className="block text-sm font-medium text-fg"
            >
              {t('settings.stopFade')}
            </label>
            <p className="mt-0.5 text-xs text-fg-hint">
              {t('settings.stopFadeHint')}
            </p>
          </div>
          <Select
            id={fadeId}
            testId="music-stop-fade"
            className="shrink-0 sm:w-40"
            searchable={false}
            options={STOP_FADES.map((seconds) => ({
              value: seconds,
              label: seconds
                ? t('settings.seconds', { count: seconds })
                : t('settings.atOnce'),
            }))}
            value={state.stopFadeSeconds}
            onChange={(stopFadeSeconds) => setSettings({ stopFadeSeconds })}
            disabled={disabled}
          />
        </div>
        <SwitchRow
          label={t('settings.zeroAfterStop')}
          description={t('settings.zeroAfterStopHint')}
          checked={state.zeroVolumeAfterStop}
          onCheckedChange={(zeroVolumeAfterStop) =>
            setSettings({ zeroVolumeAfterStop })
          }
          disabled={disabled}
          testId="music-zero-after-stop"
        />
        <SwitchRow
          label={t('player.startAtZeroVolume')}
          description={t('player.startAtZeroVolumeHint')}
          checked={state.startAtZeroVolume}
          onCheckedChange={setStartAtZeroVolume}
          disabled={disabled}
          testId="music-start-at-zero"
        />
        {state.canSyncSystemVolume && (
          <SwitchRow
            label={t('settings.syncWindows')}
            description={t('settings.syncWindowsHint')}
            checked={state.syncSystemVolume}
            onCheckedChange={(syncSystemVolume) =>
              setSettings({ syncSystemVolume })
            }
            disabled={disabled}
            testId="music-sync-system-volume"
          />
        )}
      </div>
    </SettingsSection>
  )
}
