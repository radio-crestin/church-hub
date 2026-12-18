import { useCallback, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useMediaQuery } from '~/hooks/useMediaQuery'
import { ClearSoloButton } from './ClearSoloButton'
import { DcaEditPanel } from './DcaEditPanel'
import { MuteGroupButtons } from './MuteGroupButtons'
import { useMixWriter } from '../../hooks/useMixWriter'
import { usePersistedStore } from '../../hooks/usePersistedStore'
import type { MixState, MixStrip } from '../../types'
import { groupMembers } from '../../utils/groupMembers'
import { mixerGroups } from '../../utils/mixerGroups'
import { stripSizeSetting } from '../../utils/mixingSettings'
import { ConsoleGate } from '../ConsoleGate'
import type { StripSize } from '../strip/ChannelStrip'
import { StripDesk } from '../strip/StripDesk'
import { StripGroup } from '../strip/StripGroup'

interface MixerViewProps {
  onOpenSetup: () => void
}

/** Each DCA's member strips by its number, for its meter. */
function useDcaMembers(mix: MixState | undefined) {
  return useMemo(() => {
    const members = new Map<number, string[]>()
    if (!mix) return members
    for (const [dca, strips] of groupMembers(mix, (strip) => strip.dcas)) {
      members.set(
        dca,
        strips.map((strip) => strip.id),
      )
    }
    return members
  }, [mix])
}

/**
 * The full desk: inputs, returns, buses, sends, matrices and DCAs in groups
 * that fold, the main mix pinned right, with the console's mute groups and
 * Clear solo above it. Strips come in the size chosen in Settings › Mixing ›
 * Layout; a phone always shows compact ones. A DCA's name and colour are
 * edited from its strip, in a panel above the desk.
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
  const dcaMembers = useDcaMembers(mix)
  const dca = mix.dcas.find((strip) => strip.number === editing)

  return (
    <div
      data-testid="mixing-desk"
      data-strip-size={size}
      className="flex min-h-0 min-w-0 flex-1 flex-col gap-2"
    >
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2">
        <MuteGroupButtons mix={mix} disabled={frozen} onWrite={write} />
        <ClearSoloButton disabled={frozen} />
      </div>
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
        {mixerGroups(mix).map((group) => (
          <StripGroup
            key={group.key}
            foldKey={group.key}
            label={t(`mixer.groups.${group.key}`)}
            strips={group.strips}
            size={size}
            disabled={frozen}
            onWrite={write}
            onEditStrip={onEditStrip}
            dcaMembers={dcaMembers}
          />
        ))}
      </StripDesk>
    </div>
  )
}
