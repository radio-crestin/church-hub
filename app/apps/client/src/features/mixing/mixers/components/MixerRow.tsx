import { Check } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { useSavedConsoleActions } from '../../hooks/useSavedConsoleActions'
import { useMixers } from '../hooks/useMixers'
import { useOpenMixer } from '../hooks/useOpenMixer'
import type { Mixer } from '../types'
import { MIXER_ICONS } from '../utils/mixerIcons'
import { mixerName } from '../virtual/utils/mixerName'

interface MixerRowProps {
  mixer: Mixer
  /** The one Mixer shows now. */
  isOpen: boolean
  onOpened?: () => void
  testId?: string
}

/**
 * One mixer of a list, the picker's or the empty page's: a tap opens it. The virtual mixer and the
 * connected console only change what is shown; a console that isn't the
 * connected one is connected first.
 */
export function MixerRow({
  mixer,
  isOpen,
  onOpened,
  testId = `mixer-picker-${mixer.kind}-${mixer.id}`,
}: MixerRowProps) {
  const { t } = useTranslation('mixing')
  const { data: mixers } = useMixers()
  const { open } = useOpenMixer()
  const { connect } = useSavedConsoleActions()
  const isVirtual = mixer.kind === 'virtual'
  const needsConnecting = !isVirtual && !mixer.active
  const Icon = MIXER_ICONS[mixer.kind]

  const feeding = mixers?.find((entry) => entry.active)

  const detail = mixer.virtual
    ? mixer.virtual.fromConsole && feeding
      ? t('mixers.virtualFedBy', { name: feeding.name })
      : t(mixer.virtual.channels > 0 ? 'mixers.onComputer' : 'mixers.asleep')
    : mixer.console?.kind === 'practice'
      ? t('setup.practice.title')
      : mixer.console?.host
  const isOn = mixer.virtual?.enabled ?? mixer.active
  const state = isVirtual
    ? isOn
      ? t('mixers.on')
      : null
    : needsConnecting
      ? t('mixers.connect')
      : mixer.connected
        ? t('mixers.connected')
        : t('mixers.chosen')

  const pick = () => {
    if (!needsConnecting) {
      open(mixer)
      onOpened?.()
      return
    }
    connect.mutate(mixer.id, {
      onSuccess: () => {
        open(mixer)
        onOpened?.()
      },
    })
  }

  return (
    <button
      type="button"
      onClick={pick}
      disabled={connect.isPending}
      aria-current={isOpen || undefined}
      data-testid={testId}
      className={`flex min-h-11 w-full items-center gap-2 rounded-lg px-2 py-1 text-left hover:bg-hover focus:outline-none focus-visible:ring-1 focus-visible:ring-focus disabled:opacity-60 ${isOpen ? 'bg-selected' : ''}`}
    >
      <Icon
        aria-hidden="true"
        strokeWidth={1.5}
        className="h-4 w-4 shrink-0 text-fg-label"
      />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium text-fg">
          {mixerName(mixer, t)}
        </span>
        <span className="block text-xs text-fg-hint">{detail}</span>
      </span>
      {state && (
        <span className="flex shrink-0 items-center gap-1.5 text-xs text-fg-hint">
          {isOn && (
            <span
              aria-hidden="true"
              className={`h-2 w-2 rounded-full ${mixer.connected ? 'bg-ok' : 'bg-fg-hint'}`}
            />
          )}
          {state}
        </span>
      )}
      <Check
        aria-hidden="true"
        strokeWidth={1.5}
        className={`h-4 w-4 shrink-0 text-fg ${isOpen ? '' : 'invisible'}`}
      />
    </button>
  )
}
