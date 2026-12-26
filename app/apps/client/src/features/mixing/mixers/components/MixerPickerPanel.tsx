import { Cpu, Plus } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { ConfigurationList } from './ConfigurationList'
import { ConsoleRow } from './ConsoleRow'
import type { Mixer } from '../types'

interface MixerPickerPanelProps {
  id: string
  mixers: Mixer[]
  /** Opens the Add window; none for who may not set the mixer up. */
  onAdd: (() => void) | undefined
  onClose: () => void
}

const SECTION_LABEL = 'px-2 pb-1 pt-2 text-xs font-medium text-fg-hint'

/**
 * The picker's list: the consoles, each with its address (picking another
 * connects it), the connected one with its configurations; then the virtual
 * mixer, fed by that console's USB, with its own.
 */
export function MixerPickerPanel({
  id,
  mixers,
  onAdd,
  onClose,
}: MixerPickerPanelProps) {
  const { t } = useTranslation('mixing')
  const consoles = mixers.filter((mixer) => mixer.kind === 'console')
  const virtual = mixers.find((mixer) => mixer.kind === 'virtual')
  const feeding = consoles.find((mixer) => mixer.active)

  return (
    <div
      id={id}
      role="dialog"
      aria-label={t('mixers.pickerLabel')}
      data-testid="mixer-picker"
      className="z-50 overflow-y-auto whitespace-normal border border-line bg-panel p-1 shadow-popover max-md:fixed max-md:inset-x-0 max-md:bottom-0 max-md:max-h-[80dvh] max-md:rounded-t-xl max-md:pb-[max(0.25rem,env(safe-area-inset-bottom))] md:absolute md:left-0 md:top-full md:mt-1 md:max-h-[70vh] md:w-96 md:rounded-xl"
    >
      <p className={SECTION_LABEL}>{t('mixers.consoles')}</p>
      <ul>
        {consoles.map((mixer) => (
          <li key={mixer.id}>
            <ConsoleRow mixer={mixer} />
            {mixer.active && (
              <ConfigurationList mixer={mixer} onSwitched={onClose} />
            )}
          </li>
        ))}
      </ul>
      {onAdd && (
        <button
          type="button"
          onClick={onAdd}
          data-testid="mixer-picker-add"
          className="flex h-9 w-full items-center gap-2 rounded-lg px-2 text-left text-sm text-fg-label hover:bg-hover hover:text-fg focus:outline-none focus-visible:ring-1 focus-visible:ring-focus max-md:h-11"
        >
          <Plus aria-hidden="true" strokeWidth={1.5} className="h-4 w-4" />
          {t('mixersPage.addTitle')}
        </button>
      )}
      {virtual && (
        <section
          data-testid="mixer-picker-virtual"
          className="mt-1 border-t border-line pt-1"
        >
          <div className="flex items-center gap-2 px-2 pt-2">
            <Cpu
              aria-hidden="true"
              strokeWidth={1.5}
              className="h-4 w-4 text-fg-hint"
            />
            <p className="text-sm font-medium text-fg">{t('mixers.virtual')}</p>
          </div>
          <p className="px-2 pb-1 pl-8 text-xs text-fg-hint">
            {feeding
              ? t('mixers.virtualFedBy', { name: feeding.name })
              : t('mixers.virtualNoConsole')}
          </p>
          <ConfigurationList mixer={virtual} onSwitched={onClose} />
        </section>
      )}
    </div>
  )
}
