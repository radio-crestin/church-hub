import { useRef } from 'react'

import { HistoryButtons } from './HistoryButtons'
import { MixingMenu } from './MixingMenu'
import { PaneButtons } from './PaneButtons'
import { useBarArrangement } from './useBarArrangement'
import { useAgentIsMixing } from '../../hooks/useAgentIsMixing'
import { useMixingConsole } from '../../hooks/useMixingConsole'
import { ConfigurationPicker } from '../../mixers/components/ConfigurationPicker'
import { MixerPicker } from '../../mixers/components/MixerPicker'
import type { VirtualMixerDialog } from '../../mixers/virtual/types'
import type { MixingPane } from '../../types'
import { StripClipboardButtons } from '../detail/copy-strip/StripClipboardButtons'

interface ControlBarProps {
  /** The console's strips can be selected: Copy and Paste are there. */
  showsStrips: boolean
  /** A wide screen: the panes sit around the view, their names here; narrower, they are tabs. */
  isWide: boolean
  /** The panes this view has no use for. */
  hiddenPanes: ReadonlySet<MixingPane>
  /** Where the view shown puts its own tools (ControlBarPortal). */
  toolsRef: (slot: HTMLElement | null) => void
  /** On a virtual mixer's desk: opens what sets it up. */
  onVirtualDialog?: (dialog: VirtualMixerDialog) => void
}

/** One with no room stays there unseen, so its width is known. */
const partLook = (shown: boolean) =>
  shown
    ? 'flex shrink-0 items-center gap-0.5'
    : 'pointer-events-none invisible absolute top-0 right-0 flex'

/**
 * Over the panes, always in view: the mixer shown and its configuration, Undo
 * and Redo, Copy and Paste, the panes used often and one menu with the rest.
 * What the mixer shows is in a row of its own, over its faders (MixerBar).
 * What doesn't fit is in the menu (arrangeBar). A phone has all of it in the
 * page's top bar instead (MixingPhoneHeader).
 */
export function ControlBar({
  showsStrips,
  isWide,
  hiddenPanes,
  toolsRef,
  onVirtualDialog,
}: ControlBarProps) {
  // Who only watches has nothing to undo.
  const { canControl } = useMixingConsole()
  const agentIsMixing = useAgentIsMixing()
  const barRef = useRef<HTMLDivElement>(null)
  const { showsHistory, showsClipboard, showsPanes } = useBarArrangement(barRef)

  return (
    <div
      ref={barRef}
      data-testid="mixing-control-bar"
      className="relative flex shrink-0 flex-wrap items-center gap-x-2 gap-y-1 rounded-xl border border-line bg-panel p-1"
    >
      <div data-bar-part="mixer" className="flex shrink-0 items-center gap-1">
        <MixerPicker />
        {/* Last with no mixer, which has no configurations to part from it. On the narrowest tablet Undo and Redo need its room. */}
        <span
          aria-hidden="true"
          className="mx-1 h-5 w-px bg-line last:hidden md:max-[50rem]:hidden"
        />
        <ConfigurationPicker />
      </div>
      <div className="ml-auto flex shrink-0 items-center gap-2">
        <div
          ref={toolsRef}
          data-bar-part="tools"
          data-testid="mixing-control-bar-tools"
          className="flex shrink-0 items-center gap-1 empty:hidden"
        />
        {canControl && (
          <div data-bar-part="history" className={partLook(showsHistory)}>
            <HistoryButtons />
          </div>
        )}
        {showsStrips && (
          <div data-bar-part="clipboard" className={partLook(showsClipboard)}>
            <StripClipboardButtons />
          </div>
        )}
        {isWide && (
          <div data-bar-part="panes" className={partLook(showsPanes)}>
            {/* Parts them from what is before; as wide with nothing there, so the bar's sums hold. */}
            <span
              aria-hidden="true"
              className={`mr-1 h-5 w-px ${canControl && showsHistory ? 'bg-line' : ''}`}
            />
            <PaneButtons marksAgent={agentIsMixing} />
          </div>
        )}
        <div data-bar-part="more" className="flex shrink-0">
          <MixingMenu
            showsStrips={showsStrips}
            isWide={isWide}
            hiddenPanes={hiddenPanes}
            onVirtualDialog={onVirtualDialog}
            inBar={{
              history: canControl && showsHistory,
              clipboard: showsClipboard,
              panes: isWide && showsPanes,
            }}
          />
        </div>
      </div>
    </div>
  )
}
