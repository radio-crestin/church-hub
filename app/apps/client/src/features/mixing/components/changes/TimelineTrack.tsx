import type { MouseEvent } from 'react'
import { useTranslation } from 'react-i18next'

import type { MixChange, MixLocator, MixScene } from '../../types'
import { changeLane, LANES, type Lane } from '../../utils/changeLane'
import { formatClock } from '../../utils/formatClock'
import { rulerTicks } from '../../utils/rulerTicks'
import { sceneName } from '../../utils/sceneName'

/** One change group on its lane: when it began and ended, and how many changes. */
export interface TrackGroup {
  groupId: string
  lane: Lane
  from: number
  to: number
  count: number
}

/** Change groups as the track draws them, oldest first. */
export function trackGroups(changes: MixChange[]): TrackGroup[] {
  const groups = new Map<string, TrackGroup>()
  for (const change of changes) {
    const known = groups.get(change.groupId)
    if (known) {
      known.from = Math.min(known.from, change.at)
      known.to = Math.max(known.to, change.at)
      known.count++
    } else {
      groups.set(change.groupId, {
        groupId: change.groupId,
        lane: changeLane(change.source),
        from: change.at,
        to: change.at,
        count: 1,
      })
    }
  }
  return [...groups.values()].sort((a, b) => a.from - b.from)
}

interface TimelineTrackProps {
  from: number
  to: number
  groups: TrackGroup[]
  lanes: Set<Lane>
  locators: MixLocator[]
  snapshots: MixScene[]
  /** The compared span, shaded. */
  span: { from: number; to: number } | null
  focusedGroupId: string | null
  focusedLocatorId: number | null
  onGroup: (group: TrackGroup) => void
  onMoment: (at: number) => void
  onLocator: (locator: MixLocator) => void
  onSnapshot: (scene: MixScene) => void
}

const LABEL_COLUMN = 'w-20 shrink-0'

/**
 * The service on a time ruler, like an arrangement: a lane per source with
 * its change groups, the snapshots, and the locators' flags across them.
 * A tap on empty track compares that moment with now.
 */
export function TimelineTrack({
  from,
  to,
  groups,
  lanes,
  locators,
  snapshots,
  span,
  focusedGroupId,
  focusedLocatorId,
  onGroup,
  onMoment,
  onLocator,
  onSnapshot,
}: TimelineTrackProps) {
  const { t, i18n } = useTranslation('mixing')
  const width = Math.max(to - from, 1)
  const x = (at: number) =>
    `${Math.min(100, Math.max(0, ((at - from) / width) * 100))}%`
  const inRange = (at: number) => at >= from && at <= to
  // Oldest first, so where marks overlap the newest sits on top and takes the tap.
  const flags = locators
    .filter((l) => inRange(l.at))
    .sort((a, b) => a.at - b.at)
  const diamonds = snapshots
    .filter((scene) => inRange(scene.createdAt))
    .sort((a, b) => a.createdAt - b.createdAt)
  /** Past this share of the track a label hangs to the left of its mark, so it isn't cut off. */
  const nearEnd = (at: number) => (at - from) / width > 0.85
  // A time label a flag would cover (flags near the end open to the left): left out rather than half hidden.
  const underFlag = (at: number) =>
    flags.some((l) => {
      const d = (at - l.at) / width
      return nearEnd(l.at) ? d > -0.12 && d < 0.02 : d > -0.02 && d < 0.12
    })
  const shown = LANES.filter((lane) => lanes.has(lane))

  const pick = (event: MouseEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect()
    const ratio = (event.clientX - box.left) / box.width
    onMoment(Math.round(from + Math.min(1, Math.max(0, ratio)) * width))
  }

  const row = (label: string, testId: string, children: React.ReactNode) => (
    <div className="flex items-stretch" data-testid={testId}>
      <span
        className={`${LABEL_COLUMN} flex items-center truncate pr-2 text-xs text-fg-hint`}
      >
        {label}
      </span>
      <div className="relative h-7 min-w-0 flex-1 border-b border-line [container-type:inline-size] max-md:h-11">
        {children}
      </div>
    </div>
  )

  return (
    <div
      className="@container relative select-none"
      data-testid="mixing-timeline-track"
      aria-label={t('timeline.trackLabel')}
      role="group"
    >
      {/* The compared span, the locators' lines and now, drawn first so the marks and labels sit on top. */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 right-0 left-20"
      >
        {span && (
          <div
            className="absolute inset-y-0 bg-selected"
            style={{
              left: x(span.from),
              width: `calc(${x(span.to)} - ${x(span.from)})`,
            }}
          />
        )}
        {flags.map((locator) => (
          <div
            key={locator.id}
            className="absolute inset-y-0 border-l border-dashed border-line-strong"
            style={{ left: x(locator.at) }}
          />
        ))}
        <div className="absolute inset-y-0 right-0 border-r border-fg-label" />
      </div>
      <div className="flex">
        <span className={LABEL_COLUMN} />
        <div
          className="relative h-7 min-w-0 flex-1 cursor-crosshair border-b border-line"
          onClick={pick}
          data-testid="mixing-timeline-ruler"
        >
          {rulerTicks(from, to)
            .filter((at) => (at - from) / width < 0.94 && !underFlag(at))
            .map((at, index) => (
              <span
                key={at}
                className={`absolute top-0 h-full whitespace-nowrap border-l border-line pl-1 text-xs leading-7 tabular-nums text-fg-hint ${index % 2 ? '@max-lg:hidden' : ''}`}
                style={{ left: x(at) }}
              >
                {formatClock(at, i18n.language)}
              </span>
            ))}
          {flags.map((locator) => {
            const name = locator.name || formatClock(locator.at, i18n.language)
            const focused = locator.id === focusedLocatorId
            return (
              <button
                key={locator.id}
                type="button"
                onClick={(event) => {
                  event.stopPropagation()
                  onLocator(locator)
                }}
                aria-label={t('timeline.locatorLabel', { name })}
                aria-pressed={focused}
                data-testid={`mixing-timeline-locator-${locator.id}`}
                className={`absolute top-0.5 z-10 flex h-6 max-w-32 items-center gap-1 px-1.5 text-xs focus:outline-none focus-visible:ring-1 focus-visible:ring-focus ${
                  nearEnd(locator.at)
                    ? '-translate-x-full rounded-l-md border-r-2'
                    : 'rounded-r-md border-l-2'
                } ${
                  focused
                    ? 'border-fg bg-selected text-fg'
                    : 'border-fg-label bg-panel text-fg-label hover:text-fg'
                }`}
                style={{ left: x(locator.at) }}
              >
                <span className="truncate">{name}</span>
              </button>
            )
          })}
        </div>
      </div>
      <div>
        {shown.map((lane) =>
          row(
            t(`timeline.lane.${lane}`),
            `mixing-timeline-lane-${lane}`,
            <>
              <div
                className="absolute inset-0 cursor-crosshair"
                onClick={pick}
              />
              {groups
                .filter((g) => g.lane === lane && g.to >= from && g.from <= to)
                .map((group) => {
                  const focused = group.groupId === focusedGroupId
                  return (
                    <button
                      key={group.groupId}
                      type="button"
                      onClick={() => onGroup(group)}
                      aria-label={t('timeline.groupLabel', {
                        count: group.count,
                        time: formatClock(group.from, i18n.language),
                      })}
                      aria-pressed={focused}
                      data-testid={`mixing-timeline-group-${group.groupId}`}
                      className="group/mark absolute inset-y-0 flex items-center focus:outline-none max-md:-ml-3 max-md:px-3"
                      style={{ left: `min(${x(group.from)}, 100% - 6px)` }}
                    >
                      <span
                        className={`block h-[calc(100%-0.75rem)] min-w-1.5 rounded-sm group-focus-visible/mark:ring-1 group-focus-visible/mark:ring-focus ${
                          focused
                            ? 'bg-fg'
                            : 'bg-fg-hint group-hover/mark:bg-fg-label'
                        }`}
                        style={{
                          width: `calc(${((group.to - group.from) / width) * 100}cqw + 2px)`,
                        }}
                      />
                    </button>
                  )
                })}
            </>,
          ),
        )}
      </div>
      {row(
        t('timeline.lane.snapshots'),
        'mixing-timeline-lane-snapshots',
        <>
          <div className="absolute inset-0 cursor-crosshair" onClick={pick} />
          {diamonds.map((scene) => (
            <button
              key={scene.id}
              type="button"
              onClick={() => onSnapshot(scene)}
              aria-label={t('scenes.compareLabel', {
                name: sceneName(scene, t, i18n.language),
              })}
              data-testid={`mixing-timeline-snapshot-${scene.id}`}
              className="group/mark absolute top-1/2 flex h-7 w-7 -translate-x-1/2 -translate-y-1/2 items-center justify-center focus:outline-none max-md:h-11 max-md:w-11"
              style={{ left: x(scene.createdAt) }}
            >
              <span className="block h-3 w-3 rotate-45 rounded-[2px] border border-fg-label bg-panel group-hover/mark:bg-fg-label group-focus-visible/mark:ring-1 group-focus-visible/mark:ring-focus" />
            </button>
          ))}
        </>,
      )}
    </div>
  )
}
