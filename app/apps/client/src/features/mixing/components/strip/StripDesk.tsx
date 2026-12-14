import { ChannelStrip } from './ChannelStrip'
import { StripRow } from './StripRow'
import type { MixStrip, MixValue } from '../../types'

interface StripDeskProps {
  strips: MixStrip[]
  main: MixStrip
  label: string
  disabled?: boolean
  onWrite: (value: MixValue) => void
}

/** Strips that scroll sideways, with the main mix pinned at the end, as on a console. */
export function StripDesk({
  strips,
  main,
  label,
  disabled,
  onWrite,
}: StripDeskProps) {
  return (
    <div className="flex min-h-0 flex-1 gap-2">
      <StripRow
        label={label}
        strips={strips}
        disabled={disabled}
        onWrite={onWrite}
      />
      <div className="flex shrink-0 border-l border-line pb-1 pl-2">
        <ChannelStrip strip={main} disabled={disabled} onWrite={onWrite} />
      </div>
    </div>
  )
}
