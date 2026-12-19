import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { ChangeLog } from './ChangeLog'
import { ComparePanel } from './ComparePanel'
import { LocksSection } from './LocksSection'
import {
  RANGE_MS,
  type TimelineRange,
  TimelineToolbar,
} from './TimelineToolbar'
import { TimelineTrack, type TrackGroup, trackGroups } from './TimelineTrack'
import { useMinuteClock } from '../../hooks/useMinuteClock'
import { useMixChanges } from '../../hooks/useMixChanges'
import { useMixComparison } from '../../hooks/useMixComparison'
import { useMixingConsole } from '../../hooks/useMixingConsole'
import { useMixingMutation } from '../../hooks/useMixingMutation'
import { useMixLocators } from '../../hooks/useMixLocators'
import { useMixLocks } from '../../hooks/useMixLocks'
import { useMixScenes } from '../../hooks/useMixScenes'
import { useMixSelection } from '../../hooks/useMixSelection'
import { useSceneActions } from '../../hooks/useSceneActions'
import { useTimelineWatch } from '../../hooks/useTimelineWatch'
import { ALL_MIXERS, MixerFilter } from '../../mixers/components/MixerFilter'
import { saveMixLocator } from '../../service/mixLocators'
import type { ChangeFilter } from '../../types'
import { LANE_SOURCES, LANES, type Lane } from '../../utils/changeLane'
import { targetLabel } from '../../utils/targetLabel'

/**
 * The Changes pane: every change of the service on one time ruler, a lane per source, with the
 * snapshots and locators; tap a moment, a locator or a snapshot to see what
 * differs and step back to it. Below, the same changes as a list with Undo,
 * and what the operator holds by hand.
 */
export function ChangesPane() {
  const { t } = useTranslation('mixing')
  const { mix, canControl, isConnected } = useMixingConsole()
  const { selected, selectedKey, select } = useMixSelection()
  const { comparison, compare } = useMixComparison()
  const locks = useMixLocks(true)
  const scenes = useSceneActions()
  useTimelineWatch()
  const clock = useMinuteClock()

  const [lanes, setLanes] = useState<Set<Lane>>(() => new Set(LANES))
  const [onlySelected, setOnlySelected] = useState(false)
  const [range, setRange] = useState<TimelineRange>('1h')
  const [since, setSince] = useState(() => Date.now() - RANGE_MS['1h'])
  const [focusedGroupId, setFocusedGroupId] = useState<string | null>(null)
  const [mixerId, setMixerId] = useState(ALL_MIXERS)
  const [pickingEnd, setPickingEnd] = useState(false)

  const filter = useMemo<ChangeFilter>(() => {
    const all = lanes.size === LANES.length
    return {
      since,
      sources: all ? undefined : [...lanes].flatMap((l) => LANE_SOURCES[l]),
      targets: onlySelected && selectedKey ? [selectedKey] : undefined,
      mixers: mixerId === ALL_MIXERS ? undefined : [mixerId],
    }
  }, [lanes, onlySelected, selectedKey, since, mixerId])

  const changes = useMixChanges(lanes.size > 0, filter)
  const groups = useMemo(
    () => trackGroups(changes.data?.pages.flatMap((p) => p.changes) ?? []),
    [changes.data],
  )
  const { data: locators = [] } = useMixLocators()
  const { data: snapshots = [] } = useMixScenes({ kind: 'snapshot' })
  // The track ends at now: the minute clock, or the newest change, snapshot or flag when it is later. Never Date.now() at render, which moves on every console update.
  const now = Math.max(
    clock,
    groups.reduce((latest, g) => Math.max(latest, g.to), 0),
    snapshots.reduce((latest, s) => Math.max(latest, s.createdAt), 0),
    locators.reduce((latest, l) => Math.max(latest, l.at), 0),
  )

  const mark = useMixingMutation((_: void) => saveMixLocator({}))
  const from = now - RANGE_MS[range]
  const locatorId =
    comparison?.kind === 'moments' ? (comparison.locatorId ?? null) : null
  const locator = locators.find((l) => l.id === locatorId) ?? null
  const span =
    comparison?.kind === 'moments'
      ? { from: comparison.from, to: comparison.to ?? now }
      : null

  const onRange = (next: TimelineRange) => {
    setRange(next)
    setSince(Date.now() - RANGE_MS[next])
  }
  const toggleLane = (lane: Lane) =>
    setLanes((current) => {
      const next = new Set(current)
      if (!next.delete(lane)) next.add(lane)
      return next
    })
  const onMoment = (at: number) => {
    setPickingEnd(false)
    if (pickingEnd && comparison?.kind === 'moments') {
      const [a, b] = [comparison.from, at].sort((x, y) => x - y)
      compare({ kind: 'moments', from: a, to: b })
      return
    }
    compare({ kind: 'moments', from: at, to: null })
  }
  const onGroup = (group: TrackGroup) => {
    setFocusedGroupId(group.groupId)
    document
      .querySelector(`[data-group-id="${CSS.escape(group.groupId)}"]`)
      ?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }

  return (
    <div
      data-testid="mixing-timeline"
      className="flex min-w-0 flex-col gap-3 p-3 [&>*]:shrink-0"
    >
      <p className="text-xs text-fg-hint">{t('timeline.hint')}</p>
      <TimelineToolbar
        lanes={lanes}
        onToggleLane={toggleLane}
        onlySelected={onlySelected}
        onOnlySelected={setOnlySelected}
        selectedName={selected ? targetLabel(selected, mix, t) : null}
        range={range}
        onRange={onRange}
        canControl={canControl}
        isConnected={isConnected}
        isCapturing={scenes.take.isPending}
        onCapture={() =>
          scenes.take.mutate({ kind: 'snapshot', capture: true })
        }
        onMark={() => mark.mutate()}
        mixerFilter={<MixerFilter value={mixerId} onChange={setMixerId} />}
      />
      <TimelineTrack
        from={from}
        to={now}
        groups={groups}
        lanes={lanes}
        locators={locators}
        snapshots={snapshots}
        span={span}
        focusedGroupId={focusedGroupId}
        focusedLocatorId={locatorId}
        onGroup={onGroup}
        onMoment={onMoment}
        onLocator={(l) => {
          setPickingEnd(false)
          compare({ kind: 'moments', from: l.at, to: null, locatorId: l.id })
        }}
        onSnapshot={(scene) =>
          compare({ kind: 'scene', id: scene.id, against: 'now' })
        }
      />
      {comparison && (
        <ComparePanel
          comparison={comparison}
          locator={locator}
          pickingEnd={pickingEnd}
          onPickEnd={setPickingEnd}
          onClose={() => {
            setPickingEnd(false)
            compare(null)
          }}
        />
      )}
      <LocksSection locks={locks.data ?? []} mix={mix} canResume={canControl} />
      <ChangeLog
        filter={filter}
        enabled={lanes.size > 0}
        focusedGroupId={focusedGroupId}
        onSelectStrip={select}
        empty={t('changes.emptyFiltered')}
        testId="mixing-changes"
        withNotes
      />
    </div>
  )
}
