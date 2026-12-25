import { AudioLines, SlidersVertical, Volume2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { broadcastErrorText } from '~/features/mixing/broadcast/utils/broadcastErrorText'
import { SettingsSection } from '~/features/settings/components/SettingsSection'
import { usePermissions } from '~/provider/permissions-provider'
import { RadioCard } from '~/ui/radio-card'
import { AiMixingCopy } from './AiMixingCopy'
import { type ObsSound, useObsSound } from '../../hooks/useObsSound'

const ICONS = { 'ai-mixing': SlidersVertical, 'church-hub': AudioLines }

/** Why the sound can't be switched now, in the order it is put right; null: it can. */
function whyNot(sound: ObsSound, canSetup: boolean) {
  if (!canSetup) return 'needsSetup'
  if (sound.live) return 'live'
  return sound.obsConnected ? null : 'connectFirst'
}

/** Whose sound OBS plays, where there is a choice: AI Mixing's or Church Hub's broadcast mix. */
export function OBSSoundSection() {
  const { t } = useTranslation('livestream')
  const { t: tMixing } = useTranslation('mixing')
  const { hasPermission } = usePermissions()
  const canView = hasPermission('mixing.view')
  const { sound, change } = useObsSound(canView)
  if (!canView || !sound.data || sound.data.choices.length < 2) return null
  const { source, choices, broughtOver } = sound.data
  const blocked = whyNot(sound.data, hasPermission('mixing.setup'))
  return (
    <SettingsSection
      title={t('obsSettings.sound.title')}
      description={t('obsSettings.sound.description')}
      icon={Volume2}
      testId="obs-settings-sound"
    >
      <div
        role="radiogroup"
        aria-label={t('obsSettings.sound.title')}
        className="grid gap-2 sm:grid-cols-2"
      >
        {choices.map((choice) => (
          <RadioCard
            key={choice}
            icon={ICONS[choice]}
            title={t(`obsSettings.sound.${choice}.title`)}
            caption={t(`obsSettings.sound.${choice}.caption`)}
            selected={source === choice}
            busy={change.isPending && change.variables.source === choice}
            disabled={blocked !== null || change.isPending}
            onSelect={() => change.mutate({ source: choice })}
            testId={`obs-sound-${choice}`}
          />
        ))}
      </div>
      {blocked && (
        <p
          className="mt-2 text-xs text-fg-hint"
          data-testid="obs-sound-blocked"
        >
          {t(`obsSettings.sound.${blocked}`)}
        </p>
      )}
      {change.isError && (
        <p
          role="alert"
          className="mt-2 text-sm text-danger"
          data-testid="obs-sound-error"
        >
          {broadcastErrorText(change.error, tMixing)}
        </p>
      )}
      {broughtOver && <AiMixingCopy {...broughtOver} />}
    </SettingsSection>
  )
}
