import { Volume2 } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { broadcastErrorText } from '~/features/mixing/broadcast/utils/broadcastErrorText'
import { SettingsSection } from '~/features/settings/components/SettingsSection'
import { usePermissions } from '~/provider/permissions-provider'
import { ObsSoundChoices } from './ObsSoundChoices'
import { ObsSoundConfirm } from './ObsSoundConfirm'
import { ObsSoundListen } from './ObsSoundListen'
import { ObsSoundNotes } from './ObsSoundNotes'
import { ObsSoundPutBack } from './ObsSoundPutBack'
import { type ObsSoundSource, useObsSound } from '../../../hooks/useObsSound'

/** Where OBS gets its sound: Church Hub's virtual mixer, or straight from the mixer. */
export function OBSSoundSection() {
  const { t } = useTranslation('livestream')
  const { t: tMixing } = useTranslation('mixing')
  const { hasPermission } = usePermissions()
  const canView = hasPermission('mixing.view')
  const canSetup = hasPermission('mixing.setup')
  const canHear = canSetup && hasPermission('mixing.control')
  const { sound, change, putBack } = useObsSound(canView)
  const [asked, setAsked] = useState<ObsSoundSource | null>(null)
  if (!canView || !sound.data) return null
  const { data } = sound
  const busy = change.isPending || putBack.isPending
  // The mix has channels and a mixer: there is something to hear.
  const cantPlay =
    data.problem?.key === 'obsSound.emptyMix' ||
    data.problem?.key === 'obsSound.noMixer'
  const failed = change.error ?? putBack.error

  // The first change in an OBS with sound of its own is agreed to with what it does there.
  const choose = (source: ObsSoundSource) => {
    putBack.reset()
    if (data.own) setAsked(source)
    else change.mutate({ source })
  }

  return (
    <SettingsSection
      title={t('obsSettings.sound.title')}
      description={t('obsSettings.sound.description')}
      icon={Volume2}
      testId="obs-settings-sound"
    >
      <ObsSoundChoices
        sound={data}
        switchingTo={change.isPending ? change.variables.source : null}
        disabled={!canSetup || !data.obsConnected || busy}
        onChoose={choose}
      />
      <ObsSoundNotes
        sound={data}
        canSetup={canSetup}
        busy={busy}
        onKeep={() => change.mutate({ source: null })}
      />
      {failed && (
        <p
          role="alert"
          className="mt-2 text-sm text-danger"
          data-testid="obs-sound-error"
        >
          {broadcastErrorText(failed, tMixing)}
        </p>
      )}
      {canHear && data.source !== 'church-hub' && !cantPlay && (
        <ObsSoundListen live={data.live} switching={busy} />
      )}
      {data.setSince !== null && canSetup && (
        <ObsSoundPutBack
          since={data.setSince}
          disabled={!data.obsConnected || data.live || busy}
          busy={putBack.isPending}
          onPutBack={() => {
            change.reset()
            putBack.mutate({})
          }}
        />
      )}
      {asked && data.own && (
        <ObsSoundConfirm
          source={asked}
          own={data.own}
          playsOwn={data.playsOwn}
          onCancel={() => setAsked(null)}
          onConfirm={() => {
            setAsked(null)
            change.mutate({ source: asked })
          }}
        />
      )}
    </SettingsSection>
  )
}
