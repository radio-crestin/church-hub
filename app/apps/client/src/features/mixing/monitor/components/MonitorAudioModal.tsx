import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import { MonitorMixerLine } from './MonitorMixerLine'
import { MonitorMixList } from './MonitorMixList'
import { MonitorNoMixer } from './MonitorNoMixer'
import { MonitorNowPlaying } from './MonitorNowPlaying'
import { MonitorOnMixer } from './MonitorOnMixer'
import { useMixingConsole } from '../../hooks/useMixingConsole'
import { HostFxDialog } from '../../hostfx/components/HostFxDialog'
import { useStreamSource } from '../../mixers/hooks/useStreamSource'
import { mixerName } from '../../mixers/virtual/utils/mixerName'
import { MixingRequestError } from '../../service/MixingRequestError'
import { useMonitorMixes } from '../hooks/useMonitorMixes'
import { useMonitorPlayer } from '../hooks/useMonitorPlayer'
import { useMonitorRouting } from '../hooks/useMonitorRouting'

const NOTICE =
  'rounded-xl border border-line bg-panel p-3.5 text-sm text-fg-body'

/**
 * Listen, a window over the Mixer page (a bottom sheet on a phone): the hall,
 * the stream or a monitor heard live on this phone or computer, in headphones,
 * until it is closed; while one plays, a tap outside doesn't close it. With no
 * mixer connected, or the chosen one silent, it looks for one
 * (MonitorNoMixer); the virtual mixer can be heard without one.
 */
export function MonitorAudioModal({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation('mixing')
  const { status, canControl, canSetup } = useMixingConsole()
  const { data, error, isFetching, refetch } = useMonitorMixes()
  const stream = useStreamSource()
  const isStream =
    stream !== 'console' &&
    stream !== null &&
    stream.mixerId === data?.virtual?.id
  // What plays is named as the list names it.
  const virtualName = isStream
    ? t('monitor.stream')
    : data?.virtual
      ? mixerName({ ...data.virtual, kind: 'virtual' }, t)
      : undefined
  const player = useMonitorPlayer()
  const routing = useMonitorRouting(data?.consoleId, data?.mixes)

  const listening = player.listening
  const errorStatus =
    error instanceof MixingRequestError ? error.status : undefined
  // While the mixes are read again, no console may be the answer from before a connect.
  const noMixer =
    status?.state === 'disconnected' ||
    (data?.consoleId === null && !isFetching)
  const mixer = noMixer ? null : status?.console
  // Once a mixer was here, disconnecting it is someone's choice: it isn't connected back by itself.
  const [hadMixer, setHadMixer] = useState(false)
  if (mixer && !hadMixer) setHadMixer(true)
  const mixes = noMixer ? undefined : data?.mixes
  const playsVirtual = data?.virtual?.running ?? false
  const canHear =
    playsVirtual ||
    mixes?.some((mix) => mix.usbChannels.length > 0) ||
    (data?.solo && !data.solo.problem)
  const idleText = canHear
    ? t('monitor.idle')
    : t(canControl ? 'monitor.idleRouteFirst' : 'monitor.idleAskToRoute')
  const toggle = (mixKey: string) =>
    listening === mixKey ? player.stop() : player.listen(mixKey)

  return (
    <HostFxDialog
      title={t('monitor.title')}
      description={t('monitor.intro')}
      onClose={onClose}
      closesOutside={!listening}
      testId="monitor-modal"
    >
      <div className="flex flex-col gap-4">
        <MonitorOnMixer />
        {/* What plays, its volume and Stop stay in reach while the mixes scroll under them; on a phone held sideways
            they scroll too, or they'd cover every mix. */}
        {(mixes || playsVirtual || player.state.kind !== 'idle') && (
          <div className="-top-4 z-10 -mx-5 -my-4 bg-panel px-5 py-4 [@media(min-height:35rem)]:sticky">
            <MonitorNowPlaying
              player={player}
              idleText={idleText}
              mixName={virtualName}
            />
          </div>
        )}

        {errorStatus === 403 ? (
          <p role="alert" className={NOTICE}>
            {t('monitor.player.refused')}
          </p>
        ) : noMixer ? (
          <MonitorNoMixer canSetup={canSetup} connectsByItself={!hadMixer} />
        ) : error ? (
          <div role="alert" className={`${NOTICE} flex items-center gap-3`}>
            <p className="min-w-0 flex-1">{t('monitor.unreachable')}</p>
            <Button variant="secondary" size="sm" onClick={() => refetch()}>
              {t('monitor.retry')}
            </Button>
          </div>
        ) : (
          mixer && <MonitorMixerLine console={mixer} canSetup={canSetup} />
        )}

        {mixer && status?.state !== 'connected' && (
          <p role="status" className={NOTICE}>
            {status?.state === 'connecting'
              ? t('empty.connecting')
              : status?.state === 'reading'
                ? t('empty.loading')
                : `${t('empty.notAnsweringTitle')}. ${t('empty.notAnsweringHint')}`}
          </p>
        )}

        {/* The chosen one is off, or has a new address: any other that answers can be picked. */}
        {mixer && canSetup && status?.state === 'reconnecting' && (
          <MonitorNoMixer canSetup chosenIsSilent />
        )}

        {data && (mixes || data.virtual) && (
          <MonitorMixList
            data={data}
            mixes={mixes}
            listening={listening}
            onToggle={toggle}
            routing={routing}
            canControl={canControl}
          />
        )}
      </div>
    </HostFxDialog>
  )
}
