import { Link, useNavigate } from '@tanstack/react-router'
import { ChevronLeft } from 'lucide-react'
import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'

import { useIsPhone } from '~/hooks/useIsPhone'
import { BackButton, Button } from '~/ui/button'
import { PageHeader } from '~/ui/page'
import { MonitorMixerLine } from './MonitorMixerLine'
import { MonitorMixRow } from './MonitorMixRow'
import { MonitorNoMixer } from './MonitorNoMixer'
import { MonitorNowPlaying } from './MonitorNowPlaying'
import { MonitorRoutePlan } from './MonitorRoutePlan'
import { useMixingConsole } from '../../hooks/useMixingConsole'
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
 * Monitor audio (`/mixing/monitor`): a mix from the console heard live on
 * this phone or computer, in headphones. The solo first (what the console
 * solos, through its solo loop), then Main L/R and the buses; a mix not on
 * USB can be routed there by whoever may change the console. With no mixer
 * connected, it finds one (MonitorNoMixer).
 */
export function MonitorAudioPage() {
  const { t } = useTranslation('mixing')
  const isPhone = useIsPhone()
  const navigate = useNavigate()
  const { status, canControl, canSetup } = useMixingConsole()
  const { data, error, isFetching, refetch } = useMonitorMixes()
  const player = useMonitorPlayer()
  const routing = useMonitorRouting(data?.consoleId, data?.mixes)

  useEffect(() => {
    document.title = `${t('monitor.title')} · Church Hub`
  }, [t])

  const listening = player.listening
  const errorStatus =
    error instanceof MixingRequestError ? error.status : undefined
  // 409: the server has no mixer chosen. While it is read again, the answer may be the one from before a connect.
  const noMixer =
    status?.state === 'disconnected' || (errorStatus === 409 && !isFetching)
  const mixer = noMixer ? null : status?.console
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

  return (
    <div className="h-full overflow-y-auto bg-app px-4 pt-4 pb-[max(16px,env(safe-area-inset-bottom))]">
      <main
        data-testid="monitor-page"
        className="mx-auto flex w-full max-w-md flex-col gap-4"
      >
        {isPhone ? (
          <PageHeader
            back={
              <BackButton
                destination={t('title')}
                onClick={() => void navigate({ to: '/mixing' })}
                testId="monitor-back"
              />
            }
            title={t('monitor.title')}
            description={t('monitor.intro')}
          />
        ) : (
          <header className="flex flex-col gap-1">
            <Link
              to="/mixing"
              className="-ml-2 flex h-11 w-fit items-center gap-1 rounded-lg px-2 text-sm text-fg-label hover:bg-hover hover:text-fg focus:outline-none focus-visible:ring-1 focus-visible:ring-focus"
            >
              <ChevronLeft
                aria-hidden="true"
                strokeWidth={1.5}
                className="h-4 w-4"
              />
              {t('monitor.back')}
            </Link>
            <h1 className="text-lg font-semibold text-fg">
              {t('monitor.title')}
            </h1>
            <p className="text-sm text-fg-hint">{t('monitor.intro')}</p>
          </header>
        )}

        <MonitorNowPlaying player={player} />

        {errorStatus === 403 ? (
          <p role="alert" className={NOTICE}>
            {t('monitor.player.refused')}
          </p>
        ) : noMixer ? (
          <MonitorNoMixer canSetup={canSetup} />
        ) : error && errorStatus !== 409 ? (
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

        {!noMixer && data?.mixes && (
          <section className="rounded-xl border border-line bg-panel px-3">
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
              {data.mixes.map((mix) => {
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
      </main>
    </div>
  )
}
