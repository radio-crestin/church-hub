import { useTranslation } from 'react-i18next'

import { AddMixerRow } from './AddMixerRow'
import { MixerRow } from './MixerRow'
import { Picker } from './Picker'
import { useMixingConsole } from '../../hooks/useMixingConsole'
import { consoleTitle } from '../../utils/consoleTitle'
import { useMixers } from '../hooks/useMixers'
import { useOpenMixer } from '../hooks/useOpenMixer'

/**
 * The mixer open now, and the list to open another one: the consoles (one
 * connected at a time) and the virtual mixer, then Add mixer.
 */
export function MixerPicker() {
  const { t } = useTranslation('mixing')
  const { status } = useMixingConsole()
  const { data: mixers = [] } = useMixers()
  const { mixer } = useOpenMixer()
  const isVirtual = mixer?.kind === 'virtual'
  const connected = status?.console
  const consoleState = status?.state ?? 'disconnected'
  const state = isVirtual ? 'virtual' : consoleState
  const stateText = isVirtual
    ? t('mixers.inVirtual')
    : t(`state.${consoleState}`)
  const name = isVirtual
    ? t('mixers.virtual')
    : (mixer?.name ??
      (connected ? consoleTitle(connected, t) : t('bar.noConsole')))

  return (
    <Picker
      label={t('bar.consoleLabel', { name, state: stateText })}
      listLabel={t('mixers.pickerLabel')}
      tooltip={stateText}
      testId="mixing-console-badge"
      listTestId="mixer-picker"
      state={state}
      list={(close) => (
        <>
          <ul>
            {mixers.map((entry) => (
              <li key={entry.id}>
                <MixerRow
                  mixer={entry}
                  isOpen={entry.id === mixer?.id}
                  onOpened={close}
                />
              </li>
            ))}
          </ul>
          <AddMixerRow onOpened={close} />
        </>
      )}
    >
      <span
        aria-hidden="true"
        className={`h-2 w-2 shrink-0 rounded-full ${
          (isVirtual ? mixer.connected : consoleState === 'connected')
            ? 'bg-ok'
            : 'bg-fg-hint'
        }`}
      />
      <span className="max-w-48 truncate md:font-medium">{name}</span>
      {!isVirtual && connected?.kind === 'practice' && (
        <span className="shrink-0 rounded-[5px] bg-field px-1.5 text-xs text-fg-hint max-md:hidden">
          {t('bar.practice')}
        </span>
      )}
    </Picker>
  )
}
