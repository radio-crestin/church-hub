import { ChannelStrip } from './ChannelStrip'
import type { MixStrip, MixValue } from '../../types'

interface StripRowProps {
  strips: MixStrip[]
  label: string
  disabled?: boolean
  onWrite: (value: MixValue) => void
}

/** Strips side by side, scrolling sideways when they don't fit. */
export function StripRow({ strips, label, disabled, onWrite }: StripRowProps) {
  return (
    <section
      aria-label={label}
      className="flex min-h-72 flex-1 gap-2 overflow-x-auto pb-1 scrollbar-thin"
    >
      {strips.map((strip) => (
        <ChannelStrip
          key={strip.id}
          strip={strip}
          disabled={disabled}
          onWrite={onWrite}
        />
      ))}
    </section>
  )
}
