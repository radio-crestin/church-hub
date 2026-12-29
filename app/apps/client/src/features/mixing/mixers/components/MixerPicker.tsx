import { TriangleAlert } from 'lucide-react'
import { useContext, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { InPhoneTopBarContext } from '~/ui/layout/in-phone-top-bar'
import { AddMixerRow } from './AddMixerRow'
import { MixerRow } from './MixerRow'
import { Picker } from './Picker'
import { MixingNotice } from '../../components/MixingNotice'
import { useMixingConsole } from '../../hooks/useMixingConsole'
import { useHeardWhere } from '../hooks/useHeardWhere'
import { useMixers } from '../hooks/useMixers'
import { useOpenMixer } from '../hooks/useOpenMixer'
import { useOpenMixerName } from '../hooks/useOpenMixerName'
import { MIXER_ICONS } from '../utils/mixerIcons'
import { NewVirtualMixerDialog } from '../virtual/components/NewVirtualMixerDialog'
import { NewVirtualMixerRow } from '../virtual/components/NewVirtualMixerRow'

/**
 * The mixer open now, and the list to open another one: the consoles (one
 * connected at a time) and the virtual mixers, then a way to make one more
 * and Add mixer. Under its name, who hears it: the hall, or the stream; for a
 * console that sends no levels, that, and the list says what follows from it. In a
 * phone's top bar the name is the bar's title (MixingPhoneHeader).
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
  const openName = useOpenMixerName()
  const name = openName ?? t('bar.noConsole')
  const heardWhere = useHeardWhere()
  const isConnected = consoleState === 'connected'
  const sendsNoLevels = !isVirtual && isConnected && status?.noLevels
  // What it lacks now is said first: a mixer that doesn't answer, or sends no levels.
  const problem = sendsNoLevels
    ? t('bar.noLevels')
    : !isVirtual && !isConnected && stateText
  const heard = problem || (mixer ? heardWhere(mixer) : stateText)
  const inTopBar = useContext(InPhoneTopBarContext)
  const [isMaking, setIsMaking] = useState(false)

  return (
    <>
      <Picker
        label={t('bar.consoleLabel', { name, state: heard })}
        listLabel={t('mixers.pickerLabel')}
        tooltip={stateText}
        testId="mixing-console-badge"
        isTall
        listTestId="mixer-picker"
        state={state}
        list={(close) => (
          <>
            {sendsNoLevels && (
              <div className="p-1">
                <MixingNotice
                  icon={TriangleAlert}
                  tone="warning"
                  testId="mixing-no-levels-notice"
                >
                  {t('notice.noLevels')}
                </MixingNotice>
              </div>
            )}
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
        {/* Not on a narrow phone, where who hears it needs its room. */}
        <span
          aria-hidden="true"
          className="relative shrink-0 max-[374px]:hidden"
        >
          <Icon strokeWidth={1.5} className="h-4 w-4" />
          <span
            className={`absolute -right-1 -bottom-0.5 h-2 w-2 rounded-full ring-2 ring-panel ${
              sendsNoLevels
                ? 'bg-warning'
                : (isVirtual ? mixer.virtual?.enabled : isConnected)
                  ? 'bg-ok'
                  : 'bg-fg-hint'
            }`}
          />
        </span>
        <span className="flex min-w-0 max-w-64 flex-col text-left leading-tight">
          {!(inTopBar && openName) && (
            <span className="truncate md:font-medium">{name}</span>
          )}
          {!(inTopBar && !openName) && (
            <span
              data-testid="mixer-heard"
              className={`truncate text-xs ${sendsNoLevels ? 'text-warning' : 'text-fg-hint'}`}
            >
              {heard}
            </span>
          )}
        </span>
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
