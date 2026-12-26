import { useCallback, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useMediaQuery } from '~/hooks/useMediaQuery'
import { ClearSoloButton } from './ClearSoloButton'
import { DcaEditPanel } from './DcaEditPanel'
import { DcaSpillButtons } from './DcaSpillButtons'
import { MuteGroupButtons } from './MuteGroupButtons'
import { useMixingConsole } from '../../hooks/useMixingConsole'
import { useMixWriter } from '../../hooks/useMixWriter'
import { usePersistedStore } from '../../hooks/usePersistedStore'
import { useMeterWatch } from '../../meters/hooks/useMeterWatch'
import type { MixState, MixStrip } from '../../types'
import { mixerGroups } from '../../utils/mixerGroups'
import {
  barSectionsSetting,
  stripSizeSetting,
} from '../../utils/mixingSettings'
import { spillGroups } from '../../utils/spillGroups'
import { ConsoleGate } from '../ConsoleGate'
import type { StripSize } from '../strip/ChannelStrip'
import { StripDesk } from '../strip/StripDesk'
import { StripGroup } from '../strip/StripGroup'
import { ControlBarPortal } from '../workspace/ControlBarPortal'

interface MixerViewProps {
  onOpenSetup: () => void
}

/**
 * The full desk: inputs, returns, buses, sends, matrices and DCAs in groups
 * that fold, the main mix pinned right, with the console's mute groups and
 * Clear solo above it. Strips come in the size chosen in Settings › Mixing ›
 * Layout; a phone always shows compact ones. A DCA's name and colour are
 * edited from its strip, in a panel above the desk; an X Air's DCAs show
 * their level, which it streams only while the desk watches it. A DCA's
 * Spill button shows only its strips (X AIR Edit's DCA Spill).
 */
export function MixerView({ onOpenSetup }: MixerViewProps) {
  const write = useMixWriter()
  const [chosen] = usePersistedStore(stripSizeSetting)
  const isPhone = useMediaQuery('(max-width: 767px)')
  const size = isPhone ? 'compact' : chosen
  const [editing, setEditing] = useState<number | null>(null)
  const onEditStrip = useCallback(
    (strip: MixStrip) => setEditing(strip.number),
    [],
  )

  return (
    <ConsoleGate onOpenSetup={onOpenSetup}>
      {(mix, frozen) => (
        <MixerDesk
          mix={mix}
          frozen={frozen}
          size={size}
          editing={editing}
          onEditStrip={onEditStrip}
          onCloseEdit={() => setEditing(null)}
          write={write}
        />
      )}
    </ConsoleGate>
  )
}

interface MixerDeskProps {
  mix: MixState
  frozen: boolean
  size: StripSize
  editing: number | null
  onEditStrip: (strip: MixStrip) => void
  onCloseEdit: () => void
  write: ReturnType<typeof useMixWriter>
}

function MixerDesk({
  mix,
  frozen,
  size,
  editing,
  onEditStrip,
  onCloseEdit,
  write,
}: MixerDeskProps) {
  const { t } = useTranslation('mixing')
  const { status } = useMixingConsole()
  // An X Air reports its DCAs' levels (meter bank 8, the `console` set): watched only while the desk is shown.
  const showsDcaMeters = status?.console?.kind === 'xair'
  useMeterWatch(['console'], null, showsDcaMeters)
  const dca = mix.dcas.find((strip) => strip.number === editing)
  const [bar] = usePersistedStore(barSectionsSetting)
  const [chosenSpill, setSpilled] = useState<number | null>(null)
  // With the Spill buttons hidden, nothing could end a spill: the whole desk shows.
  const spilled = bar.spill ? chosenSpill : null
  const groups = mixerGroups(mix)
  const shown = spilled === null ? groups : spillGroups(groups, spilled)

  return (
    <div
      data-testid="mixing-desk"
      data-strip-size={size}
      className="flex min-h-0 min-w-0 flex-1 flex-col gap-2"
    >
      {/* In the control bar, so the strips keep the height a row of them took. */}
      <ControlBarPortal>
        {bar.muteGroups && (
          <MuteGroupButtons mix={mix} disabled={frozen} onWrite={write} />
        )}
        {bar.spill && (
          <DcaSpillButtons
            dcas={mix.dcas}
            spilled={spilled}
            onSpill={setSpilled}
          />
        )}
        <ClearSoloButton disabled={frozen} />
      </ControlBarPortal>
      {dca && (
        <DcaEditPanel
          key={dca.id}
          dca={dca}
          disabled={frozen}
          onWrite={write}
          onClose={onCloseEdit}
        />
      )}
      <StripDesk main={mix.main} size={size} disabled={frozen} onWrite={write}>
        {shown.map((group) => (
          <StripGroup
            key={group.key}
            foldKey={group.key}
            label={t(`mixer.groups.${group.key}`)}
            strips={group.strips}
            size={size}
            disabled={frozen}
            onWrite={write}
            onEditStrip={onEditStrip}
            showsDcaMeters={showsDcaMeters}
          />
        ))}
      </StripDesk>
    </div>
  )
}
