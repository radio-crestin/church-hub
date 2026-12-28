import { Headphones, Loader2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { ObsNeedsNotice } from '~/features/livestream/components/ObsNeedsNotice'
import { ObsPutBackButton } from '~/features/livestream/components/obs-settings/sound/ObsPutBackButton'
import { ObsSoundConfirm } from '~/features/livestream/components/obs-settings/sound/ObsSoundConfirm'
import { useConnectObs } from '~/features/livestream/hooks'
import { useHearMix } from '~/features/livestream/hooks/useHearMix'
import { useObsSound } from '~/features/livestream/hooks/useObsSound'
import { Button } from '~/ui/button'
import { MixerInObsNotes } from './MixerInObsNotes'
import { MixerInObsState } from './MixerInObsState'
import type { BroadcastStatus } from '../../broadcast/types'
import { useMixingConsole } from '../../hooks/useMixingConsole'
import { useMixers } from '../../mixers/hooks/useMixers'
import type { Mixer } from '../../mixers/types'
import { mixerName } from '../../mixers/virtual/utils/mixerName'
import { MonitorNowPlaying } from '../../monitor/components/MonitorNowPlaying'

interface MixerInObsProps {
  mixer: Mixer
  status: BroadcastStatus | undefined
}

/**
 * Where the desk's virtual mixer is heard: whether OBS plays it, the one button that sets OBS up for it (connected
 * first, when it isn't), the way back, and "Listen" on this device.
 */
export function MixerInObs({ mixer, status }: MixerInObsProps) {
  const { t, i18n } = useTranslation('mixing')
  const { canControl, canSetup } = useMixingConsole()
  const { data: mixers = [] } = useMixers()
  const { sound, change, putBack } = useObsSound(true, mixer.id)
  const { refetch } = sound
  const obs = useConnectObs()
  const [asked, setAsked] = useState(false)
  const busy = change.isPending || putBack.isPending
  const hear = useHearMix(busy)
  useEffect(() => {
    void refetch()
  }, [obs.isConnected, refetch])
  const { data } = sound
  if (!data) return null

  const name = mixerName(mixer, t)
  const isHeard =
    status?.running === true &&
    status.output?.target === 'obs' &&
    status.output.feeds?.[0]?.state === 'connected'
  const isEmpty = data.problem?.key === 'obsSound.emptyMix'
  const cantPlay = isEmpty || data.problem?.key === 'obsSound.noMixer'
  const isChosen = data.mixer === mixer.id && data.obsConnected
  const other = mixers.find(({ id }) => id === data.mixer && id !== mixer.id)
  const isListening = hear.player.state.kind !== 'idle'

  const use = () => {
    change.reset()
    putBack.reset()
    setAsked(true)
    if (data.obsConnected) return
    // The question is the person's to answer: a new OBS would else get Church Hub's sound as it connects.
    change.mutate({ source: null }, { onSuccess: obs.connect })
  }

  return (
    <section
      aria-label={t('virtual.obs.label')}
      className="flex flex-col gap-3 rounded-xl border border-line bg-panel py-1.5 pr-1.5 pl-3"
      data-testid="mixer-in-obs"
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <MixerInObsState
          sound={data}
          mixer={mixer}
          mixers={mixers}
          isHeard={isHeard}
          isSwitching={change.isPending}
        />
        <span className="flex flex-wrap gap-2">
          {canControl && canSetup && !isListening && !cantPlay && (
            <Button
              variant="secondary"
              size="sm"
              disabled={hear.starting || busy || (data.live && !hear.running)}
              onClick={hear.listen}
              data-testid="mixer-listen"
            >
              <Headphones size={16} strokeWidth={1.5} aria-hidden="true" />
              {t('virtual.obs.listen')}
            </Button>
          )}
          {canSetup && data.setSince !== null && (
            <ObsPutBackButton
              date={new Date(data.setSince).toLocaleDateString(i18n.language, {
                dateStyle: 'long',
              })}
              disabled={!data.obsConnected || data.live || busy}
              busy={putBack.isPending}
              onPutBack={() => {
                change.reset()
                putBack.mutate({})
              }}
            />
          )}
          {canSetup && !isHeard && !isChosen && (
            <Button
              size="sm"
              disabled={
                cantPlay ||
                busy ||
                (asked && obs.isConnecting) ||
                data.waitingMixer === mixer.id
              }
              onClick={use}
              data-testid="mixer-use-in-obs"
            >
              {change.isPending && (
                <Loader2
                  size={16}
                  strokeWidth={1.5}
                  aria-hidden="true"
                  className="animate-spin"
                />
              )}
              {t('virtual.obs.use')}
            </Button>
          )}
        </span>
      </div>
      {asked && !data.obsConnected && (
        <ObsNeedsNotice needs={obs.needs} hasFailed={obs.hasFailed} />
      )}
      <MixerInObsNotes
        sound={data}
        mixer={mixer}
        name={name}
        canSetup={canSetup}
        busy={busy}
        failed={change.error ?? putBack.error ?? hear.failed}
        onKeep={() => change.mutate({ source: null })}
      />
      {isListening && <MonitorNowPlaying player={hear.player} />}
      {asked && data.obsConnected && (
        <ObsSoundConfirm
          source="church-hub"
          own={data.own}
          playsOwn={data.playsOwn}
          mixer={name}
          replaces={other && mixerName(other, t)}
          live={data.live}
          onCancel={() => setAsked(false)}
          onConfirm={() => {
            setAsked(false)
            change.mutate({ source: 'church-hub', mixer: mixer.id })
          }}
        />
      )}
    </section>
  )
}
