import { CloudOff } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'

import { BackendStatusDetails } from './BackendStatusDetails'
import { useBackendStatus } from '../hooks/useBackendStatus'
import type { BackendStatus } from '../service/backendStatus'

/** The popover's width, and the room kept between it and the row. */
const WIDTH = 288
const GAP = 8

/** What the sidebar row says, or null while everything answers. */
function labelKey({ sync, relay }: BackendStatus): string | null {
  if (sync.enabled && sync.unreachableSince !== null)
    return 'backendStatus.notSynced'
  if (relay.enabled && relay.unreachableSince !== null)
    return 'backendStatus.remoteOffline'
  return null
}

/**
 * One quiet row in the sidebar while Church Hub's backend doesn't answer:
 * "Changes not synced", grey like everything that isn't live. It opens the
 * details (last sync, changes waiting, next try) and clears by itself once
 * the backend answers again. Never a dialog: the app works on as it was.
 */
export function BackendStatusIndicator({
  isCollapsed,
}: {
  isCollapsed: boolean
}) {
  const { t } = useTranslation('sidebar')
  const { data: status } = useBackendStatus()
  const [anchor, setAnchor] = useState<DOMRect | null>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const key = status ? labelKey(status) : null

  useEffect(() => {
    if (!anchor) return
    const close = (event: Event) => {
      const target = event.target as Node
      if (
        panelRef.current?.contains(target) ||
        buttonRef.current?.contains(target)
      )
        return
      setAnchor(null)
    }
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setAnchor(null)
    }
    document.addEventListener('pointerdown', close)
    document.addEventListener('keydown', closeOnEscape)
    return () => {
      document.removeEventListener('pointerdown', close)
      document.removeEventListener('keydown', closeOnEscape)
    }
  }, [anchor])

  if (!status || !key) return null
  const label = t(key)
  const pending = status.sync.unreachableSince ? status.sync.pendingCount : 0

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        data-testid="backend-status-indicator"
        aria-expanded={anchor !== null}
        title={isCollapsed ? label : undefined}
        aria-label={label}
        onClick={() =>
          setAnchor((open) =>
            open ? null : (buttonRef.current?.getBoundingClientRect() ?? null),
          )
        }
        className={`flex w-full h-9 max-md:h-11 items-center gap-3 rounded-lg px-3 md:px-2.5 text-sm text-fg-label hover:bg-hover hover:text-fg transition-colors ${isCollapsed ? 'md:justify-center' : ''}`}
      >
        <CloudOff size={18} strokeWidth={1.5} className="shrink-0" />
        <span className={`truncate ${isCollapsed ? 'md:hidden' : ''}`}>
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
        createPortal(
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
            <BackendStatusDetails status={status} />
          </div>,
          document.body,
        )}
    </>
  )
}
