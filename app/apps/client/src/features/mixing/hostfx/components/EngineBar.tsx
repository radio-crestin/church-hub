import { useNavigate } from '@tanstack/react-router'
import { Plus } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import { EngineStat } from './EngineStat'
import { HostFxNotice } from './HostFxNotice'
import type { HostFxLive } from '../types'
import { deviceText } from '../utils/deviceText'
import { engineText } from '../utils/engineText'

interface EngineBarProps {
  engine: HostFxLive['engine'] | undefined
  canSetup: boolean
  /** Why a slot can't be added now (no console), or null. */
  addBlocked: string | null
  onAdd: () => void
}

/**
 * The audio engine in one row: whether it runs (only while a slot has
 * effects), the interface, CPU and dropouts; then the way to the audio interface's settings and
 * "Add slot"; and, when the audio process died, its effects coming back.
 */
export function EngineBar({
  engine,
  canSetup,
  addBlocked,
  onAdd,
}: EngineBarProps) {
  const { t } = useTranslation('mixing')
  const navigate = useNavigate()
  const state = engine?.state ?? 'stopped'
  const running = state === 'running'
  return (
    <div
      className="flex flex-wrap items-center gap-x-5 gap-y-2 rounded-xl border border-line bg-panel px-3.5 py-2.5"
      data-testid="hostfx-engine"
      data-state={state}
    >
      <div className="flex items-center gap-2.5">
        <span
          aria-hidden="true"
          className={`h-2 w-2 shrink-0 rounded-full ${
            running
              ? 'bg-ok'
              : 'shadow-[inset_0_0_0_1.5px_var(--color-fg-hint)]'
          }`}
        />
        <EngineStat
          value={t(`hostFx.engine.state.${state}`)}
          label={t('hostFx.engine.runsWhile')}
          testId="hostfx-engine-state"
        />
      </div>
      {engine?.device && (
        <EngineStat
          value={deviceText(engine.device, t)}
          label={t('hostFx.engine.interface')}
        />
      )}
      {running && engine?.cpu && (
        <EngineStat
          value={`${Math.round(engine.cpu.average)}%`}
          label={t('hostFx.engine.cpu')}
        />
      )}
      {running && engine?.dropouts !== undefined && (
        <EngineStat
          value={String(engine.dropouts)}
          label={t('hostFx.engine.dropouts')}
        />
      )}
      <div className="ml-auto flex flex-wrap items-center gap-2 max-sm:w-full">
        <Button
          variant="outline"
          size="sm"
          onClick={() => void navigate({ to: '/settings/mixing/effects' })}
          data-testid="hostfx-interface"
          className="max-sm:h-11 max-sm:flex-1"
        >
          {t('hostFx.engine.audioInterface')}
        </Button>
        {canSetup && (
          <Button
            size="sm"
            disabled={addBlocked !== null}
            data-tooltip={addBlocked ?? undefined}
            onClick={onAdd}
            data-testid="hostfx-add-slot"
            className="max-sm:h-11 max-sm:flex-1"
          >
            <Plus aria-hidden="true" size={14} strokeWidth={1.75} />
            {t('hostFx.engine.addSlot')}
          </Button>
        )}
      </div>
      {state === 'error' && engine?.message && (
        <p
          className="basis-full text-xs text-fg-label"
          data-testid="hostfx-engine-message"
        >
          {engineText(engine.message, t)}
        </p>
      )}
      {engine?.recovery && (
        <div className="basis-full">
          <HostFxNotice testId="hostfx-engine-recovery">
            <p>
              {t(`hostFx.engine.recovery.${engine.recovery.state}`, {
                attempt: engine.recovery.attempt,
                max: engine.recovery.max,
              })}
            </p>
          </HostFxNotice>
        </div>
      )}
    </div>
  )
}
