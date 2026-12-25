import { measureElement, useVirtualizer } from '@tanstack/react-virtual'
import { memo, type ReactNode, useRef } from 'react'

import { useListScrollElement } from '~/ui/scroll/useListScrollElement'
import type { LibraryTrack } from '../types'

/** A row's height until one is on screen. */
const ESTIMATED_ROW_HEIGHT = 44
const ROW_GAP = 2

interface RowProps {
  track: LibraryTrack
  renderRow: (track: LibraryTrack) => ReactNode
}

/** A row stays as it is while the list scrolls past it. */
const Row = memo(function Row({ track, renderRow }: RowProps) {
  return renderRow(track)
})

/**
 * A list of tracks that draws only the rows on screen: a church's library
 * has hundreds, and each one drawn slows down the whole page.
 */
export function TrackRows({
  tracks,
  renderRow,
}: {
  tracks: LibraryTrack[]
  renderRow: RowProps['renderRow']
}) {
  const listRef = useRef<HTMLDivElement>(null)
  const scroll = useListScrollElement(listRef)
  // Most rows are plain ones, the lowest there are: how high that is depends
  // on the list's width and the text size, so it is read off the screen.
  const plainHeight = useRef(Number.POSITIVE_INFINITY)
  const virtualizer = useVirtualizer({
    count: tracks.length,
    getScrollElement: () => scroll.element,
    scrollMargin: scroll.offset,
    estimateSize: () =>
      Number.isFinite(plainHeight.current)
        ? plainHeight.current
        : ESTIMATED_ROW_HEIGHT,
    measureElement: (row, entry, instance) => {
      const height = measureElement(row, entry, instance)
      if (height > 0)
        plainHeight.current = Math.min(plainHeight.current, height)
      return height
    },
    gap: ROW_GAP,
    overscan: 10,
    getItemKey: (index) => tracks[index].playlistItemId ?? tracks[index].id,
  })

  return (
    <div
      ref={listRef}
      className="relative"
      style={{ height: virtualizer.getTotalSize() }}
      data-testid="music-track-list"
    >
      {virtualizer.getVirtualItems().map((item) => (
        <div
          key={item.key}
          data-index={item.index}
          ref={virtualizer.measureElement}
          className="absolute left-0 top-0 w-full"
          style={{ transform: `translateY(${item.start - scroll.offset}px)` }}
        >
          <Row track={tracks[item.index]} renderRow={renderRow} />
        </div>
      ))}
    </div>
  )
}
