import { useRef } from 'react'

import { useIsPhone } from '~/hooks/useIsPhone'
import { AgentActivity } from './AgentActivity'
import { HistoryButtons } from './HistoryButtons'
import { MixingMenu } from './MixingMenu'
import { PaneButtons } from './PaneButtons'
import { useBarArrangement } from './useBarArrangement'
import { ViewSwitcher } from './ViewSwitcher'
import { useAgentIsMixing } from '../../hooks/useAgentIsMixing'
import { useMixingConsole } from '../../hooks/useMixingConsole'
import { useMixingPanes } from '../../hooks/useMixingPanes'
import { ConfigurationPicker } from '../../mixers/components/ConfigurationPicker'
import { MixerPicker } from '../../mixers/components/MixerPicker'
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
  /** Where the view shown puts its own tabs and tools (ControlBarPortal); on a phone its tools are in the top bar. */
  tabsRef: (slot: HTMLElement | null) => void
  toolsRef: (slot: HTMLElement | null) => void
}

/** One with no room stays there unseen, so its width is known. */
const partLook = (shown: boolean) =>
  shown
    ? 'flex shrink-0 items-center gap-0.5'
    : 'pointer-events-none invisible absolute top-0 right-0 flex'

/**
 * Over the panes, always in view: the mixer shown and its configuration, the
 * views (where the sidebar doesn't list them), the view's own tabs, Undo,
 * Redo, Copy and Paste, the panes by name and one menu with the rest. Every
 * one says its name. Where it doesn't all fit, the view's tabs take a second
 * row, Undo beside them, and the menu has the rest (arrangeBar). On a phone
 * the mixer, its configuration and the menu are in the page's top bar
 * (MixingPhoneHeader).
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
}: ControlBarProps) {
  const isPhone = useIsPhone()
  const { toggle } = useMixingPanes()
  // Who only watches has nothing to undo.
  const { canControl } = useMixingConsole()
  const agentIsMixing = useAgentIsMixing()
  const barRef = useRef<HTMLDivElement>(null)
  // The terminals' tabs take all the room the rest leaves them.
  const tabsGrow = view === 'agents'
  const { viewsAbove, tabsBelow, history, clipboard, showsPanes, showsAgent } =
    useBarArrangement(barRef, !isPhone, tabsGrow)
  const historyButtons = !isPhone && !tabsGrow && canControl && (
    <div data-bar-part="history" className={partLook(history !== 'more')}>
      <HistoryButtons />
    </div>
  )
  const clipboardButtons = !isPhone && showsStrips && (
    <div data-bar-part="clipboard" className={partLook(clipboard !== 'more')}>
      <StripClipboardButtons />
    </div>
  )

  return (
    <div
      ref={barRef}
      data-testid="mixing-control-bar"
      className="relative flex shrink-0 flex-wrap items-center gap-x-2 gap-y-1 rounded-xl border border-line bg-panel p-1"
    >
      {!isPhone && (
        <div data-bar-part="mixer" className="flex shrink-0 items-center gap-1">
          <MixerPicker />
          {/* Last with no mixer, which has no configurations to part from it. */}
          <span
            aria-hidden="true"
            className="mx-1 h-5 w-px bg-line last:hidden"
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
        className={
          tabsBelow
            ? 'order-last flex basis-full items-center gap-2'
            : 'contents'
        }
      >
        <div
          ref={tabsRef}
          data-testid="mixing-control-bar-tabs"
          className={`flex items-center gap-1 empty:hidden max-md:order-last max-md:w-full max-md:min-w-0 ${
            tabsGrow
              ? 'md:min-w-60 md:flex-1'
              : tabsBelow
                ? // Longer than the bar, they wrap (a virtual mixer's, on a tablet).
                  'min-w-0'
                : 'md:shrink-0 md:before:mr-1 md:before:h-5 md:before:w-px md:before:bg-line'
          }`}
        />
        {tabsBelow && (
          <div className="ml-auto flex shrink-0 items-center gap-2">
            {history === 'second' && historyButtons}
            {clipboard === 'second' && clipboardButtons}
          </div>
        )}
      </div>
      <div className="ml-auto flex shrink-0 items-center gap-2 max-md:hidden">
        {!isPhone && (
          <>
            <div
              ref={toolsRef}
              data-bar-part="tools"
              data-testid="mixing-control-bar-tools"
              className="flex shrink-0 items-center gap-1 empty:hidden"
            />
            {agentIsMixing && (
              <div data-bar-part="agent" className={partLook(showsAgent)}>
                <AgentActivity onOpen={() => toggle('agent', true)} />
              </div>
            )}
            {history !== 'second' && historyButtons}
            {clipboard !== 'second' && clipboardButtons}
            {isWide && (
              <div data-bar-part="panes" className={partLook(showsPanes)}>
                {/* Parts them from what is before; as wide with nothing there, so the bar's sums hold. */}
                <span
                  aria-hidden="true"
                  className={`mr-1 h-5 w-px ${history === 'first' ? 'bg-line' : ''}`}
                />
                <PaneButtons
                  hidden={hiddenPanes}
                  marksAgent={agentIsMixing && !showsAgent}
                />
              </div>
            )}
            <div data-bar-part="more" className="flex shrink-0">
              <MixingMenu
                showsStrips={showsStrips}
                isWide={isWide}
                hiddenPanes={hiddenPanes}
                inBar={{
                  history: !tabsGrow && canControl && history !== 'more',
                  clipboard: clipboard !== 'more',
                  panes: showsPanes,
                  // In words, or as a mark on its panel's name.
                  agent: showsAgent || (isWide && showsPanes),
                }}
              />
            </div>
          </>
        )}
      </div>
    </div>
  )
}
