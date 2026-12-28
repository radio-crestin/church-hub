import { useRef } from 'react'

import { useIsPhone } from '~/hooks/useIsPhone'
import { HistoryButtons } from './HistoryButtons'
import { MixingMenu } from './MixingMenu'
import { PaneButtons } from './PaneButtons'
import { useBarArrangement } from './useBarArrangement'
import { ViewSwitcher } from './ViewSwitcher'
import { useAgentIsMixing } from '../../hooks/useAgentIsMixing'
import { useMixingConsole } from '../../hooks/useMixingConsole'
import { ConfigurationPicker } from '../../mixers/components/ConfigurationPicker'
import { MixerPicker } from '../../mixers/components/MixerPicker'
import type { VirtualMixerDialog } from '../../mixers/virtual/types'
import type { MixingPane, MixingView } from '../../types'
import { StripClipboardButtons } from '../detail/copy-strip/StripClipboardButtons'

interface ControlBarProps {
  view: MixingView
  onView: (view: MixingView) => void
  /** The console's strips can be selected: Copy and Paste are there. */
  showsStrips: boolean
  /** A wide screen: the panes sit around the view, their names here; narrower, they are tabs. */
  isWide: boolean
  /** The panes this view has no use for. */
  hiddenPanes: ReadonlySet<MixingPane>
  /** The views, where no sidebar lists them (a phone, a page's own window). */
  showViews: boolean
  /** Where the view shown puts the terminals' tabs and its tools (ControlBarPortal); on a phone its tools are in the top bar. */
  tabsRef: (slot: HTMLElement | null) => void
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
 * Over the panes, always in view, with what belongs to the whole page: the
 * mixer shown and its configuration, the views (where the sidebar doesn't
 * list them), the open terminals, Undo and Redo, Copy and Paste, the panes
 * used often and one menu with the rest. What the mixer shows is in a row of
 * its own, over its faders (MixerBar). What doesn't fit is in the menu (arrangeBar). On a phone the
 * mixer, its configuration and the menu are in the page's top bar
 * (MixingPhoneHeader), and nothing is left here with no views to list.
 */
export function ControlBar({
  view,
  onView,
  showsStrips,
  isWide,
  hiddenPanes,
  showViews,
  tabsRef,
  toolsRef,
  onVirtualDialog,
}: ControlBarProps) {
  const isPhone = useIsPhone()
  // Who only watches has nothing to undo.
  const { canControl } = useMixingConsole()
  const agentIsMixing = useAgentIsMixing()
  const barRef = useRef<HTMLDivElement>(null)
  const hasTerminals = view === 'agents'
  const { viewsAbove, tabsBelow, showsHistory, showsClipboard, showsPanes } =
    useBarArrangement(barRef, !isPhone, hasTerminals)
  const hasHistory = !hasTerminals && canControl

  return (
    <div
      ref={barRef}
      data-testid="mixing-control-bar"
      className="relative flex shrink-0 flex-wrap items-center gap-x-2 gap-y-1 rounded-xl border border-line bg-panel p-1 max-md:border-0 max-md:bg-transparent max-md:p-0"
    >
      {!isPhone && (
        <div data-bar-part="mixer" className="flex shrink-0 items-center gap-1">
          <MixerPicker />
          {/* Last with no mixer, which has no configurations to part from it. On the narrowest tablet Undo and Redo need its room. */}
          <span
            aria-hidden="true"
            className="mx-1 h-5 w-px bg-line last:hidden md:max-[50rem]:hidden"
          />
          <ConfigurationPicker />
        </div>
      )}
      {showViews && (
        <div
          className={`flex max-md:order-last max-md:w-full ${
            viewsAbove ? 'md:order-first md:basis-full' : 'md:shrink-0'
          }`}
        >
          <ViewSwitcher value={view} onChange={onView} />
        </div>
      )}
      <div
        ref={tabsRef}
        data-testid="mixing-control-bar-tabs"
        className={`flex items-center gap-1 empty:hidden max-md:order-last max-md:w-full max-md:min-w-0 ${
          tabsBelow
            ? 'md:order-last md:min-w-0 md:basis-full'
            : 'md:min-w-60 md:flex-1'
        }`}
      />
      {!isPhone && (
        <div className="ml-auto flex shrink-0 items-center gap-2">
          <div
            ref={toolsRef}
            data-bar-part="tools"
            data-testid="mixing-control-bar-tools"
            className="flex shrink-0 items-center gap-1 empty:hidden"
          />
          {hasHistory && (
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
                className={`mr-1 h-5 w-px ${hasHistory && showsHistory ? 'bg-line' : ''}`}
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
                history: hasHistory && showsHistory,
                clipboard: showsClipboard,
                panes: isWide && showsPanes,
              }}
            />
          </div>
        </div>
      )}
    </div>
  )
}
