import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import { MonitorMixerLine } from './MonitorMixerLine'
import { MonitorMixRow } from './MonitorMixRow'
import { MonitorNoMixer } from './MonitorNoMixer'
import { MonitorNowPlaying } from './MonitorNowPlaying'
import { MonitorRoutePlan } from './MonitorRoutePlan'
import { MonitorVirtualMixer } from './MonitorVirtualMixer'
import { useMixingConsole } from '../../hooks/useMixingConsole'
import { HostFxDialog } from '../../hostfx/components/HostFxDialog'
import { MixingRequestError } from '../../service/MixingRequestError'
import { planText } from '../../utils/planText'
import { useMonitorMixes } from '../hooks/useMonitorMixes'
import { useMonitorPlayer } from '../hooks/useMonitorPlayer'
import { useMonitorRouting } from '../hooks/useMonitorRouting'
import type { MonitorMix } from '../types'

const usbText = (channels: number[]) =>
  channels.length === 2 && channels[1] === (channels[0] as number) + 1
    ? `${channels[0]}-${channels[1]}`
    : channels.join(', ')

const NOTICE =
  'rounded-xl border border-line bg-panel p-3.5 text-sm text-fg-body'

/**
 * Monitor audio, a modal over the Mixer page (a bottom sheet on a phone): a
 * mix heard live on this phone or computer, in headphones, until it is
 * closed; while one plays, a tap outside doesn't close it. The console's
 * mixes: the solo first (what the console solos, through its solo loop), then
 * Main L/R and the buses; one not on USB can be routed there by whoever may
 * change the console. With no mixer connected, or the chosen one silent, it
 * looks for one (MonitorNoMixer). The virtual mixer, whole or one part of it,
 * comes after them, its inputs making a long list; first when it plays and
 * there is no console.
 */
export function MonitorAudioModal({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation('mixing')
  const { status, canControl, canSetup } = useMixingConsole()
  const { data, error, isFetching, refetch } = useMonitorMixes()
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
  const listenersOf = (mixKey: string) =>
    data?.streams.find((s) => s.mixKey === mixKey)?.listeners ?? 0
  const toggle = (mixKey: string) =>
    listening === mixKey ? player.stop() : player.listen(mixKey)

  const routeActions = (mix: MonitorMix) => {
    if (!canControl) return undefined
    if (mix.usbChannels.length === 0) {
      return (
        <button
          type="button"
          onClick={() => routing.planRoute(mix.mix)}
          disabled={routing.planningKey !== null}
          aria-label={t('monitor.routeLabel', { name: mix.label })}
          data-testid={`monitor-route-${mix.mixKey}`}
          className="h-11 shrink-0 rounded-lg bg-field px-3 text-sm font-medium text-fg-label hover:bg-hover hover:text-fg focus:outline-none focus-visible:ring-1 focus-visible:ring-focus disabled:opacity-50"
        >
          {t('monitor.route')}
        </button>
      )
    }
    if (!mix.held) return undefined
    return (
      <button
        type="button"
        onClick={() => {
          if (listening === mix.mixKey) player.stop()
          routing.release(mix.mix)
        }}
        disabled={routing.releasing}
        aria-label={t('monitor.releaseLabel', { name: mix.label })}
        data-testid={`monitor-release-${mix.mixKey}`}
        className="h-11 shrink-0 rounded-lg px-3 text-sm font-medium text-fg-label hover:bg-hover hover:text-fg focus:outline-none focus-visible:ring-1 focus-visible:ring-focus disabled:opacity-50"
      >
        {t('monitor.release')}
      </button>
    )
  }

  const virtualMixer = data?.virtual && (
    <MonitorVirtualMixer
      mixer={data.virtual}
      listening={listening}
      listenersOf={listenersOf}
      onToggle={toggle}
      canControl={canControl}
    />
  )
  const virtualFirst = !mixer && playsVirtual

  return (
    <HostFxDialog
      title={t('monitor.title')}
      description={t('monitor.intro')}
      onClose={onClose}
      closesOutside={!listening}
      testId="monitor-modal"
    >
      <div className="flex flex-col gap-4">
        {/* What plays, its volume and Stop stay in reach while the mixes scroll under them; on a phone held sideways
            they scroll too, or they'd cover every mix. */}
        {(mixes || playsVirtual || player.state.kind !== 'idle') && (
          <div className="-top-4 z-10 -mx-5 -my-4 bg-panel px-5 py-4 [@media(min-height:35rem)]:sticky">
            <MonitorNowPlaying player={player} idleText={idleText} />
          </div>
        )}

        {virtualFirst && virtualMixer}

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
              : `${t('empty.notAnsweringTitle')}. ${t('empty.notAnsweringHint')}`}
          </p>
        )}

        {/* The chosen one is off, or has a new address: any other that answers can be picked. */}
        {mixer && canSetup && status?.state === 'reconnecting' && (
          <MonitorNoMixer canSetup chosenIsSilent />
        )}

        {data && mixes && (
          <section className="border-t border-line">
            <h2 className="sr-only">{t('monitor.mixes')}</h2>
            <ul className="divide-y divide-line">
              {data.solo && (
                <MonitorMixRow
                  mixKey="solo"
                  label={data.solo.label}
                  hint={
                    data.solo.problem
                      ? planText(data.solo.problem, t)
                      : t('monitor.soloHint')
                  }
                  playable={!data.solo.problem}
                  active={listening === 'solo'}
                  listeners={listenersOf('solo')}
                  onListen={() => toggle('solo')}
                />
              )}
              {mixes.map((mix) => {
                const lost = data.routings.some(
                  (r) => r.mixKey === mix.mixKey && r.state === 'lost',
                )
                return (
                  <MonitorMixRow
                    key={mix.mixKey}
                    mixKey={mix.mixKey}
                    label={mix.label}
                    hint={
                      lost
                        ? t('monitor.lost')
                        : mix.usbChannels.length
                          ? t('monitor.usb', {
                              channels: usbText(mix.usbChannels),
                            })
                          : t('monitor.notOnUsb')
                    }
                    playable={mix.usbChannels.length > 0}
                    active={listening === mix.mixKey}
                    listeners={listenersOf(mix.mixKey)}
                    onListen={() => toggle(mix.mixKey)}
                    actions={routeActions(mix)}
                  >
                    {routing.plan?.plan.mixKey === mix.mixKey && (
                      <MonitorRoutePlan
                        plan={routing.plan.plan}
                        applying={routing.applying}
                        onApply={() => routing.apply(mix.mix)}
                        onCancel={routing.cancelPlan}
                      />
                    )}
                  </MonitorMixRow>
                )
              })}
            </ul>
          </section>
        )}

        {!virtualFirst && virtualMixer}
      </div>
    </HostFxDialog>
  )
}
