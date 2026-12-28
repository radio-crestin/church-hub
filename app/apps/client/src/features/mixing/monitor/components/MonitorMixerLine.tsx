import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import { MonitorMixerRow } from './MonitorMixerRow'
import { useSavedConsoleActions } from '../../hooks/useSavedConsoleActions'
import { useMixers } from '../../mixers/hooks/useMixers'
import { mixerName } from '../../mixers/virtual/utils/mixerName'
import type { MixingConsole } from '../../types'
import { consoleTitle } from '../../utils/consoleTitle'

interface MonitorMixerLineProps {
  console: MixingConsole
  canSetup: boolean
}

/** The mixer the mixes below come from; with several known, another is picked right here. */
export function MonitorMixerLine({ console, canSetup }: MonitorMixerLineProps) {
  const { t } = useTranslation('mixing')
  const [isOpen, setIsOpen] = useState(false)
  const listId = useId()
  const { data: mixers = [] } = useMixers()
  const { connect } = useSavedConsoleActions()
  // The virtual mixer is in this list too, and is no console.
  const consoles = mixers.filter((mixer) => mixer.kind === 'console')
  const name =
    consoles.find((mixer) => mixer.active)?.name ?? consoleTitle(console, t)
  const canChange = canSetup && consoles.length > 1

  return (
    <section data-testid="monitor-mixer">
      <div className="flex min-h-11 items-center gap-3">
        <p className="min-w-0 flex-1 truncate text-sm text-fg-label">
          {t('monitor.mixer.from')}{' '}
          <span className="font-medium text-fg">{name}</span>
        </p>
        {canChange && (
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setIsOpen((open) => !open)}
            aria-expanded={isOpen}
            aria-controls={listId}
            data-testid="monitor-change-mixer"
          >
            {t(isOpen ? 'monitor.mixer.done' : 'monitor.mixer.change')}
          </Button>
        )}
      </div>
      {canChange && isOpen && (
        <ul id={listId} className="-mx-2 flex flex-col pb-1">
          {consoles.map((mixer) => (
            <li key={mixer.id}>
              <MonitorMixerRow
                name={mixerName(mixer, t)}
                address={
                  mixer.console?.kind === 'practice'
                    ? t('setup.practice.title')
                    : (mixer.console?.host ?? '')
                }
                chosen={
                  mixer.active ? { connected: mixer.connected } : undefined
                }
                onConnect={() => connect.mutate(mixer.id)}
                disabled={connect.isPending}
              />
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
