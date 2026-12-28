import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { AddMixerRow } from './AddMixerRow'
import { MixerRow } from './MixerRow'
import { Picker } from './Picker'
import { useMixingConsole } from '../../hooks/useMixingConsole'
import { consoleTitle } from '../../utils/consoleTitle'
import { useMixers } from '../hooks/useMixers'
import { useOpenMixer } from '../hooks/useOpenMixer'
import { MIXER_ICONS } from '../utils/mixerIcons'
import { NewVirtualMixerDialog } from '../virtual/components/NewVirtualMixerDialog'
import { NewVirtualMixerRow } from '../virtual/components/NewVirtualMixerRow'
import { mixerName } from '../virtual/utils/mixerName'

/**
 * The mixer open now, and the list to open another one: the consoles (one
 * connected at a time) and the virtual mixers, then a way to make one more
 * and Add mixer.
 */
export function MixerPicker() {
  const { t } = useTranslation('mixing')
  const { status } = useMixingConsole()
  const { data: mixers = [] } = useMixers()
  const { mixer, open } = useOpenMixer()
  const isVirtual = mixer?.kind === 'virtual'
  const Icon = MIXER_ICONS[mixer?.kind ?? 'console']
  const connected = status?.console
  const consoleState = status?.state ?? 'disconnected'
  const state = isVirtual ? 'virtual' : consoleState
  const stateText = isVirtual
    ? t('mixers.inVirtual')
    : t(`state.${consoleState}`)
  const name = mixer
    ? mixerName(mixer, t)
    : connected
      ? consoleTitle(connected, t)
      : t('bar.noConsole')
  const [isMaking, setIsMaking] = useState(false)

  return (
    <>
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
            <div className="mt-1 border-t border-line pt-1">
              <NewVirtualMixerRow
                onPicked={() => {
                  close()
                  setIsMaking(true)
                }}
              />
              <AddMixerRow onOpened={close} />
            </div>
          </>
        )}
      >
        <span aria-hidden="true" className="relative shrink-0">
          <Icon strokeWidth={1.5} className="h-4 w-4" />
          <span
            className={`absolute -right-1 -bottom-0.5 h-2 w-2 rounded-full ring-2 ring-panel ${
              (
                isVirtual
                  ? mixer.virtual?.enabled
                  : consoleState === 'connected'
              )
                ? 'bg-ok'
                : 'bg-fg-hint'
            }`}
          />
        </span>
        <span className="max-w-48 truncate md:font-medium">{name}</span>
        {!isVirtual && connected?.kind === 'practice' && (
          <span className="shrink-0 rounded-[5px] bg-field px-1.5 text-xs text-fg-hint max-xl:hidden">
            {t('bar.practice')}
          </span>
        )}
      </Picker>
      {isMaking && (
        <NewVirtualMixerDialog
          onClose={() => setIsMaking(false)}
          onCreated={(id) => {
            setIsMaking(false)
            open({ kind: 'virtual', id })
          }}
        />
      )}
    </>
  )
}
