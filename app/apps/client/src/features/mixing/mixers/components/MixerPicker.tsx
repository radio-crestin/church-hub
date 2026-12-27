import { Plus } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { MixerRow } from './MixerRow'
import { Picker } from './Picker'
import { useMixingConsole } from '../../hooks/useMixingConsole'
import { consoleTitle } from '../../utils/consoleTitle'
import { useMixers } from '../hooks/useMixers'
import { useOpenMixer } from '../hooks/useOpenMixer'
import { NewVirtualMixerDialog } from '../virtual/components/NewVirtualMixerDialog'
import { useOpenVirtualMixer } from '../virtual/hooks/useOpenVirtualMixer'
import { mixerName } from '../virtual/utils/mixerName'

/** The mixer open now, and the list to open another one: the consoles (one connected at a time) and the virtual mixers, with a way to make one more. */
export function MixerPicker() {
  const { t } = useTranslation('mixing')
  const { status, canSetup } = useMixingConsole()
  const { data: mixers = [] } = useMixers()
  const { mixer } = useOpenMixer()
  const isVirtual = mixer?.kind === 'virtual'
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
  const openVirtual = useOpenVirtualMixer()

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
            {canSetup && (
              <button
                type="button"
                onClick={() => {
                  close()
                  setIsMaking(true)
                }}
                className="mt-1 flex min-h-11 w-full items-center gap-2 rounded-lg border-t border-line px-2 py-1 text-left text-sm font-medium text-fg hover:bg-hover focus:outline-none focus-visible:ring-1 focus-visible:ring-focus"
                data-testid="mixer-picker-new-virtual"
              >
                <Plus
                  aria-hidden="true"
                  strokeWidth={1.5}
                  className="h-4 w-4 shrink-0 text-fg-label"
                />
                {t('virtual.new.title')}
              </button>
            )}
          </>
        )}
      >
        <span
          aria-hidden="true"
          className={`h-2 w-2 shrink-0 rounded-full ${
            (isVirtual ? mixer.virtual?.enabled : consoleState === 'connected')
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
      {isMaking && (
        <NewVirtualMixerDialog
          onClose={() => setIsMaking(false)}
          onCreated={(id) => {
            setIsMaking(false)
            openVirtual(id)
          }}
        />
      )}
    </>
  )
}
