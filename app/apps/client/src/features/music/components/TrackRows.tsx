import { useVirtualizer } from '@tanstack/react-virtual'
import { memo, type ReactNode, useRef } from 'react'

import { useListScrollElement } from '~/ui/scroll/useListScrollElement'
import type { LibraryTrack } from '../types'

const ESTIMATED_ROW_HEIGHT = 54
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
  const virtualizer = useVirtualizer({
    count: tracks.length,
    getScrollElement: () => scroll.element,
    scrollMargin: scroll.offset,
    estimateSize: () => ESTIMATED_ROW_HEIGHT,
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
