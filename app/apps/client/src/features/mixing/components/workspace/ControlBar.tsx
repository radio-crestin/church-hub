import { useRef } from 'react'

import { HistoryButtons } from './HistoryButtons'
import { ListenBarButton } from './ListenBarButton'
import { MixingMenu } from './MixingMenu'
import { PaneButton } from './PaneButton'
import { useBarArrangement } from './useBarArrangement'
import { useAgentIsMixing } from '../../hooks/useAgentIsMixing'
import { useMixingConsole } from '../../hooks/useMixingConsole'
import { ConfigurationPicker } from '../../mixers/components/ConfigurationPicker'
import { MixerPicker } from '../../mixers/components/MixerPicker'
import type { VirtualMixerDialog } from '../../mixers/virtual/types'
import { StripClipboardButtons } from '../detail/copy-strip/StripClipboardButtons'

interface ControlBarProps {
  /** The console's strips can be selected: Copy and Paste are there. */
  showsStrips: boolean
  /** On a virtual mixer's desk: opens what sets it up. */
  onVirtualDialog?: (dialog: VirtualMixerDialog) => void
}

/**
 * One with no room stays there unseen, so its width is known: the same as
 * when it is shown, or a bar between the two would swap them without end.
 */
const partLook = (shown: boolean) =>
  `flex shrink-0 items-center gap-0.5 ${shown ? '' : 'pointer-events-none invisible absolute top-0 right-0'}`

/**
 * Over the faders: the mixer they belong to, with who hears it, and its
 * configuration; then Undo and Redo, Copy and Paste, Listen, the panels at
 * the right by name, and More. What the mixer shows is in a row of its own
 * under it (MixerBar). What doesn't fit is in More (arrangeBar), and the
 * mixer's name shortens last. A phone has all of it in the page's top bar
 * instead (MixingPhoneHeader).
 */
export function ControlBar({ showsStrips, onVirtualDialog }: ControlBarProps) {
  // Who only watches has nothing to undo.
  const { canControl } = useMixingConsole()
  const agentIsMixing = useAgentIsMixing()
  const barRef = useRef<HTMLDivElement>(null)
  const shows = useBarArrangement(barRef)

  return (
    <div
      ref={barRef}
      data-testid="mixing-control-bar"
      className="relative flex shrink-0 items-center gap-2 rounded-xl border border-line bg-panel p-1"
    >
      <div data-bar-part="mixer" className="flex min-w-0 items-center">
        <MixerPicker />
      </div>
      <div
        data-bar-part="configuration"
        className={partLook(shows.configuration)}
      >
        {/* Last with no mixer, which has no configurations to part from it. */}
        <span
          aria-hidden="true"
          className="mr-2 h-5 w-px bg-line last:hidden"
        />
        <ConfigurationPicker />
      </div>
      <div className="ml-auto flex shrink-0 items-center gap-2">
        {canControl && (
          <div
            data-bar-part="history"
            className="flex shrink-0 items-center gap-0.5"
          >
            <HistoryButtons />
          </div>
        )}
        {showsStrips && (
          <div data-bar-part="clipboard" className={partLook(shows.clipboard)}>
            <StripClipboardButtons />
          </div>
        )}
        <div data-bar-part="listen" className="flex shrink-0 items-center">
          {/* Parts it from what is before; as wide with nothing there, so the bar's sums hold. */}
          <span
            aria-hidden="true"
            className={`mr-1 h-5 w-px ${canControl ? 'bg-line' : ''}`}
          />
          <ListenBarButton />
        </div>
        <div data-bar-part="changes" className={partLook(shows.changes)}>
          <PaneButton pane="changes" />
        </div>
        <div data-bar-part="agent" className={partLook(shows.agent)}>
          <PaneButton pane="agent" isMixing={agentIsMixing} />
        </div>
        <div data-bar-part="more" className="flex shrink-0">
          <MixingMenu
            view="mixer"
            showsStrips={showsStrips}
            onVirtualDialog={onVirtualDialog}
            inBar={shows}
          />
        </div>
      </div>
    </div>
  )
}
