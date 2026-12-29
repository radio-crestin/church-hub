import type { ReactNode } from 'react'

import { ChannelStrip, type StripSize } from './ChannelStrip'
import { useMixSelection } from '../../hooks/useMixSelection'
import { useOpenStrip } from '../../hooks/useOpenStrip'
import { useMeterWatch } from '../../meters/hooks/useMeterWatch'
import type { MixStrip, MixValue } from '../../types'
import { mixTargetKey } from '../../utils/mixValueKey'

interface StripDeskProps {
  /** The strip groups, scrolling sideways when they don't fit. */
  children: ReactNode
  main: MixStrip
  size: StripSize
  disabled?: boolean
  onWrite: (value: MixValue, end?: boolean) => void
}

const LEVELS = ['levels'] as const

/** Strip groups that scroll sideways, with the main mix pinned at the end, as on a console; their meters stream while it is on screen. */
export function StripDesk({
  children,
  main,
  size,
  disabled,
  onWrite,
}: StripDeskProps) {
  const { selectedKey } = useMixSelection()
  const openStrip = useOpenStrip()
  useMeterWatch(LEVELS)
  // On a computer the desk takes the room it is given (contain): the web view
  // of Linux and the Mac laid out the whole page for a change inside a strip.
  return (
    <div className="flex min-h-72 min-w-0 flex-1 gap-2 max-md:min-h-[55dvh] lg:contain-layout lg:contain-size">
      <div className="flex min-w-0 flex-1 gap-3 overflow-x-auto pb-1 scrollbar-thin">
        {children}
      </div>
      <div className="flex shrink-0 border-l border-line pb-1 pl-2">
        <ChannelStrip
          strip={main}
          size={size}
          selected={selectedKey === mixTargetKey({ kind: 'main' })}
          disabled={disabled}
          onSelect={openStrip}
          onWrite={onWrite}
        />
      </div>
    </div>
  )
}
