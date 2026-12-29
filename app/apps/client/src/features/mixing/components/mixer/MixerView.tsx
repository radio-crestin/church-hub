import { Fragment, useCallback, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useIsPhone } from '~/hooks/useIsPhone'
import { DcaEditPanel } from './DcaEditPanel'
import { MixerBar } from './MixerBar'
import { MuteGroups } from './MuteGroups'
import { SpillNote } from './SpillNote'
import { StripTabs } from './StripTabs'
import { useMixerTraits } from '../../hooks/useMixerTraits'
import { useMixWriter } from '../../hooks/useMixWriter'
import { useMuteGroups } from '../../hooks/useMuteGroups'
import { usePersistedStore } from '../../hooks/usePersistedStore'
import { useMeterWatch } from '../../meters/hooks/useMeterWatch'
import { EffectsSection } from '../../routing-fx/effects/EffectsSection'
import type { MixState, MixStrip } from '../../types'
import { mixerGroups } from '../../utils/mixerGroups'
import { stripSizeSetting, stripTabSetting } from '../../utils/mixingSettings'
import { spillGroups } from '../../utils/spillGroups'
import { openStripTab, stripTabsOf, tabGroups } from '../../utils/stripTabs'
import { ConsoleGate } from '../ConsoleGate'
import type { StripSize } from '../strip/ChannelStrip'
import { StripDesk } from '../strip/StripDesk'
import { StripGroup } from '../strip/StripGroup'

/**
 * The console's desk, the main mix pinned right. Its tabs, in the bar over
 * it, choose what it shows: the channels, the groups (DCAs, and the mute
 * groups beside them), the outputs, the effects with every setting of theirs, or all of them in groups
 * that fold. Strips come in the size chosen in Settings › Mixing › Layout; a
 * phone always shows compact ones. A DCA's name and colour are edited from
 * its strip, in a panel above the desk, and Channels there shows its channels
 * alone (X AIR Edit's DCA Spill); an X Air's DCAs show their level, which it
 * streams only while the desk watches it.
 */
export function MixerView() {
  const write = useMixWriter()
  const [chosen] = usePersistedStore(stripSizeSetting)
  const isPhone = useIsPhone()
  const size = isPhone ? 'compact' : chosen
  const [editing, setEditing] = useState<number | null>(null)
  const onEditStrip = useCallback(
    (strip: MixStrip) => setEditing(strip.number),
    [],
  )

  return (
    <ConsoleGate>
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
  // An X Air and a WING report their DCAs' levels (the `console` set): watched only while the desk is shown.
  const traits = useMixerTraits()
  const showsDcaMeters = traits?.consoleMeters === true
  useMeterWatch(['console'], null, showsDcaMeters)
  const dca = mix.dcas.find((strip) => strip.number === editing)
  const [chosenTab, setTab] = usePersistedStore(stripTabSetting)
  const [spilled, setSpilled] = useState<number | null>(null)
  const spilledDca = mix.dcas.find((strip) => strip.number === spilled)
  const muteGroups = useMuteGroups()
  const groups = mixerGroups(mix)
  const tab = openStripTab(groups, chosenTab, traits?.effects ?? 0)
  const shown = spilledDca
    ? spillGroups(groups, spilledDca.number)
    : tabGroups(groups, tab)
  // The console's effects themselves, under what brings them in and back.
  const showsRacks = tab === 'effects' && !spilledDca
  const onSpill = useCallback(
    (number: number) => setSpilled((now) => (now === number ? null : number)),
    [],
  )

  return (
    <div
      data-testid="mixing-desk"
      data-strip-size={size}
      className="flex min-h-0 min-w-0 flex-1 flex-col gap-2"
    >
      <MixerBar>
        <StripTabs
          tabs={stripTabsOf(groups, traits?.effects ?? 0)}
          value={tab}
          onChange={setTab}
          mutingGroups={muteGroups
            .filter((group) => group.muting)
            .map((group) => group.number)}
          instead={
            spilledDca && (
              <SpillNote
                name={
                  spilledDca.name ||
                  t('strip.dca', { number: spilledDca.number })
                }
                isEmpty={shown.every((group) => group.key === 'dcas')}
                onEnd={() => setSpilled(null)}
              />
            )
          }
        />
      </MixerBar>
      {dca && (
        <DcaEditPanel
          key={dca.id}
          dca={dca}
          disabled={frozen}
          onWrite={write}
          onClose={onCloseEdit}
        />
      )}
      <div
        className={
          showsRacks
            ? // A phone's page scrolls as a whole.
              'flex min-h-0 min-w-0 flex-1 flex-col gap-3 scrollbar-thin md:overflow-y-auto'
            : 'contents'
        }
      >
        {/* A WING's effects have no strips of their own: its slots alone. */}
        {shown.length > 0 && (
          <div
            className={
              showsRacks ? 'flex min-w-0 shrink-0 md:h-108' : 'contents'
            }
          >
            <StripDesk
              main={mix.main}
              size={size}
              disabled={frozen}
              onWrite={write}
            >
              {shown.map((group) => (
                <Fragment key={group.key}>
                  {/* Beside the DCAs, and first there: at hand with one press on Groups. */}
                  {group.key === 'dcas' && !spilledDca && (
                    <MuteGroups mix={mix} disabled={frozen} onWrite={write} />
                  )}
                  <StripGroup
                    groupKey={group.key}
                    folds={tab === 'all'}
                    label={
                      // A DCA's channels come and go without them: they would push the faders down.
                      tab === 'all' || (shown.length > 1 && !spilledDca)
                        ? t(`mixer.groups.${group.key}`)
                        : null
                    }
                    strips={group.strips}
                    size={size}
                    disabled={frozen}
                    onWrite={write}
                    onEditStrip={onEditStrip}
                    onSpill={onSpill}
                    spilled={spilled}
                    showsDcaMeters={showsDcaMeters}
                  />
                </Fragment>
              ))}
            </StripDesk>
          </div>
        )}
        {showsRacks && <EffectsSection />}
      </div>
    </div>
  )
}
