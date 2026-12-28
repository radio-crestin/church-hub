import { Cable, Search, Unplug } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import { EmptyState } from '~/ui/page'
import { MonitorMixerRow } from './MonitorMixerRow'
import { useAddMixer } from '../../mixers/hooks/useAddMixer'
import { useConnectFoundMixer } from '../hooks/useConnectFoundMixer'
import { useFindMixers } from '../hooks/useFindMixers'

/**
 * Monitor audio with no mixer to hear: it looks for one. The only one that
 * answers is connected by itself, several are picked from here, and none
 * says so, with a button to where a mixer is added. Whoever may not set up
 * Mixing is told whom to ask.
 */
export function MonitorNoMixer({
  canSetup,
  connectsByItself = false,
  chosenIsSilent = false,
}: {
  canSetup: boolean
  /** False when a mixer was chosen here: another one, or the same one again, is only connected by a tap. */
  connectsByItself?: boolean
  /** The mixer chosen here doesn't answer, as the page says already: only what to do about it is shown. */
  chosenIsSilent?: boolean
}) {
  const { t } = useTranslation('mixing')
  const addMixer = useAddMixer()
  const { data, isFetching, isError, refetch } = useFindMixers(canSetup)
  const { mutate: connect, isPending } = useConnectFoundMixer()
  const connectedByItself = useRef(false)
  const only =
    !isFetching && data?.mixers.length === 1 ? data.mixers[0] : undefined

  useEffect(() => {
    // Once: a mixer that then doesn't connect stays to be picked by hand.
    if (!connectsByItself || !only || connectedByItself.current) return
    connectedByItself.current = true
    connect(only)
  }, [connectsByItself, only, connect])

  if (!canSetup) {
    return (
      <EmptyState
        icon={Unplug}
        title={t('empty.disconnectedTitle')}
        hint={t('empty.askToConnect')}
        testId="monitor-no-mixer"
      />
    )
  }
  if (isPending || isFetching) {
    return (
      <EmptyState
        icon={isPending ? Cable : Search}
        title={t(isPending ? 'empty.connecting' : 'monitor.mixer.searching')}
        testId="monitor-finding-mixer"
      />
    )
  }
  if (data && data.mixers.length > 0) {
    return (
      <section className="-mx-2" data-testid="monitor-choose-mixer">
        <h2 className="px-2 text-base font-medium text-fg">
          {t('monitor.mixer.choose')}
        </h2>
        <ul className="mt-2 flex flex-col">
          {data.mixers.map((mixer) => (
            <li key={`${mixer.host}:${mixer.port}`}>
              <MonitorMixerRow
                name={mixer.title}
                address={mixer.host}
                onConnect={() => connect(mixer)}
              />
            </li>
          ))}
        </ul>
      </section>
    )
  }
  const actions = (
    <div className="mt-2 flex flex-wrap justify-center gap-2">
      <Button size="sm" onClick={addMixer} data-testid="monitor-add-mixer">
        {t('monitor.mixer.add')}
      </Button>
      <Button
        size="sm"
        variant="secondary"
        onClick={() => refetch()}
        data-testid="monitor-search-again"
      >
        {t('monitor.mixer.searchAgain')}
      </Button>
    </div>
  )
  if (chosenIsSilent) return actions
  const known = data?.savedNames ?? []
  return (
    <EmptyState
      icon={Unplug}
      title={t(
        known.length ? 'monitor.mixer.silentTitle' : 'monitor.mixer.noneTitle',
      )}
      hint={
        isError
          ? t('mixersPage.searchFailed')
          : known.length
            ? t('monitor.mixer.silentHint', { names: known.join(', ') })
            : t('monitor.mixer.noneHint')
      }
      testId="monitor-no-mixer"
      action={actions}
    />
  )
}
