import { CloudOff } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { createPagePortal } from '~/features/kept-pages/service/createPagePortal'
import { useAnchoredPopover } from '~/ui/popover'
import { BackendStatusDetails } from './BackendStatusDetails'
import { useBackendStatus } from '../hooks/useBackendStatus'
import type { BackendStatus } from '../service/backendStatus'

/** The popover's width, and the room kept between it and the row. */
const WIDTH = 288
const GAP = 8

/** What the sidebar row says, or null while everything answers. */
function labelKey({ sync, relay }: BackendStatus): string | null {
  if (sync.updateRequired) return 'backendStatus.updateToSync'
  if (sync.waitsForService) return 'backendStatus.afterService'
  if (sync.enabled && sync.unreachableSince !== null)
    return 'backendStatus.notSynced'
  if (relay.enabled && relay.unreachableSince !== null)
    return 'backendStatus.remoteOffline'
  return null
}

/**
 * One quiet row in the sidebar while Church Hub's backend doesn't answer:
 * "Changes not synced", grey like everything that isn't live; "Update to
 * sync" while this version is too old for it, "Syncs after the service"
 * while the first sync after an update waits for one to end. It opens the details (last
 * sync, changes waiting, next try) and clears by itself once the sync goes
 * on. Never a dialog: the app works on as it was.
 */
export function BackendStatusIndicator({
  isCollapsed,
}: {
  isCollapsed: boolean
}) {
  const { t } = useTranslation('sidebar')
  const { data: status } = useBackendStatus()
  const { anchor, toggle, close, buttonRef, panelRef } = useAnchoredPopover()
  const key = status ? labelKey(status) : null

  if (!status || !key) return null
  const label = t(key)
  const { sync } = status
  const isHeld =
    sync.unreachableSince !== null ||
    sync.updateRequired ||
    sync.waitsForService
  const pending = isHeld ? sync.pendingCount : 0

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        data-testid="backend-status-indicator"
        aria-expanded={anchor !== null}
        data-tooltip={isCollapsed ? label : undefined}
        aria-label={label}
        onClick={toggle}
        className={`flex w-full min-h-9 max-md:min-h-11 items-center gap-3 rounded-lg px-3 py-1.5 md:px-2.5 text-left text-sm leading-tight text-fg-label hover:bg-hover hover:text-fg transition-colors ${isCollapsed ? 'md:justify-center' : ''}`}
      >
        <CloudOff size={18} strokeWidth={1.5} className="shrink-0" />
        {/* Wraps rather than widen the sidebar, which is as wide as its rows. */}
        <span className={`w-0 grow ${isCollapsed ? 'md:hidden' : ''}`}>
          {label}
        </span>
        {pending > 0 && (
          <span
            className={`ml-auto text-xs text-fg-hint tabular-nums ${isCollapsed ? 'md:hidden' : ''}`}
          >
            {pending}
          </span>
        )}
      </button>
      {anchor &&
        createPagePortal(
          <div
            ref={panelRef}
            role="dialog"
            aria-label={label}
            className="fixed z-50 rounded-[10px] border border-line bg-panel p-3 shadow-popover"
            style={{
              width: Math.min(WIDTH, window.innerWidth - GAP * 2),
              left: Math.min(anchor.left, window.innerWidth - WIDTH - GAP),
              bottom: window.innerHeight - anchor.top + GAP,
            }}
          >
            <BackendStatusDetails status={status} onLeave={close} />
          </div>,
          document.body,
        )}
    </>
  )
}
