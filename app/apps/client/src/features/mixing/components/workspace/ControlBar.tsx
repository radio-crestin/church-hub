import { useIsPhone } from '~/hooks/useIsPhone'
import { AgentActivity } from './AgentActivity'
import { MixingMenu } from './MixingMenu'
import { ViewSwitcher } from './ViewSwitcher'
import { useMixingPanes } from '../../hooks/useMixingPanes'
import { AddMixerButton } from '../../mixers/components/AddMixerButton'
import { ConfigurationPicker } from '../../mixers/components/ConfigurationPicker'
import { MixerPicker } from '../../mixers/components/MixerPicker'
import type { MixingView } from '../../types'
import { StripClipboardButtons } from '../detail/copy-strip/StripClipboardButtons'

interface ControlBarProps {
  view: MixingView
  onView: (view: MixingView) => void
  /** The console's desk is shown. */
  showsDesk: boolean
  /** The console's strips can be selected: Copy and Paste are there. */
  showsStrips: boolean
  /** A wide screen: the panes sit around the view; narrower, they are tabs. */
  isWide: boolean
  /** The views, where no sidebar lists them (a phone, a page's own window). */
  showViews: boolean
  /** Where the view shown puts its own tabs and tools (ControlBarPortal). */
  tabsRef: (slot: HTMLElement | null) => void
  toolsRef: (slot: HTMLElement | null) => void
}

/**
 * Over the panes, always in view: the mixer shown, Add mixer and its
 * configuration, the views (where the sidebar doesn't list them), the view's
 * own tabs and tools, Copy and Paste, the agent at work and one menu with the rest. Every
 * one says its name. On a phone the mixer and the menu are in the page's top
 * bar (MixingPhoneHeader).
 */
export function ControlBar({
  view,
  onView,
  showsDesk,
  showsStrips,
  isWide,
  showViews,
  tabsRef,
  toolsRef,
}: ControlBarProps) {
  const isPhone = useIsPhone()
  const { toggle } = useMixingPanes()
  return (
    <div
      data-testid="mixing-control-bar"
      className="flex shrink-0 flex-wrap items-center gap-x-2 gap-y-1 rounded-xl border border-line bg-panel p-1"
    >
      <div className="flex min-w-0 items-center gap-1 max-md:w-full max-md:justify-between">
        {!isPhone && (
          <>
            <MixerPicker />
            <AddMixerButton />
            <span aria-hidden="true" className="mx-1 h-5 w-px bg-line" />
          </>
        )}
        <ConfigurationPicker />
        {isPhone && <AddMixerButton />}
      </div>
      {showViews && <ViewSwitcher value={view} onChange={onView} />}
      <div
        ref={tabsRef}
        data-testid="mixing-control-bar-tabs"
        className="peer/tabs flex min-w-60 flex-1 items-center gap-1 empty:hidden max-md:order-last max-md:basis-full"
      />
      {/* On a phone the view's tools wrap under the views; the tabs' row comes last. */}
      <div className="flex grow flex-wrap items-center justify-end gap-1 max-md:contents md:peer-not-empty/tabs:grow-0">
        <div
          ref={toolsRef}
          data-testid="mixing-control-bar-tools"
          className="flex flex-wrap items-center gap-x-3 gap-y-1 empty:hidden max-md:w-full"
        />
        {!isPhone && (
          <>
            {showsStrips && <StripClipboardButtons />}
            <AgentActivity onOpen={() => toggle('agent', true)} />
            <MixingMenu
              showsDesk={showsDesk}
              showsStrips={showsStrips}
              isWide={isWide}
            />
          </>
        )}
      </div>
    </div>
  )
}
