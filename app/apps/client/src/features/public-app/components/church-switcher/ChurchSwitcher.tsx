import { ChevronsUpDown } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'

import { ChurchAvatar } from './ChurchAvatar'
import { ChurchHeader } from './ChurchHeader'
import { ChurchSwitcherPanel } from './ChurchSwitcherPanel'
import { useHasOtherChurches } from '../../hooks/useHasOtherChurches'
import { pageChurch } from '../../service/pageChurch'

const PANEL_MIN_WIDTH = 280
const PANEL_GAP = 6
const VIEWPORT_MARGIN = 8

/** Where the panel opens: under the trigger, as wide as the sidebar, kept on screen. */
function placeUnder(trigger: HTMLElement) {
  const box = trigger.getBoundingClientRect()
  const sidebar = trigger.closest('aside')?.getBoundingClientRect().width ?? 0
  const width = Math.min(
    Math.max(sidebar - 16, PANEL_MIN_WIDTH),
    window.innerWidth - 2 * VIEWPORT_MARGIN,
  )
  const left = Math.max(
    VIEWPORT_MARGIN,
    Math.min(box.left, window.innerWidth - width - VIEWPORT_MARGIN),
  )
  return { top: box.bottom + PANEL_GAP, left, width }
}

/**
 * The web app's church switcher, under the sidebar's header: the church
 * this browser has open, and a panel to go to another of the account's
 * churches without signing in again (like a workspace switcher). With no
 * other church to go to, just the church's name (ChurchHeader).
 */
export function ChurchSwitcher({ isCollapsed }: { isCollapsed: boolean }) {
  const { t } = useTranslation('sidebar')
  const current = pageChurch()
  const name = current
    ? (current.churchName ?? t('churchSwitcher.unnamed'))
    : t('churchSwitcher.guest')
  const triggerRef = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  const [place, setPlace] = useState<ReturnType<typeof placeUnder> | null>(null)
  const hasOtherChurches = useHasOtherChurches()

  useLayoutEffect(() => {
    if (!open || !triggerRef.current) return
    const trigger = triggerRef.current
    const update = () => setPlace(placeUnder(trigger))
    update()
    window.addEventListener('resize', update)
    return () => window.removeEventListener('resize', update)
  }, [open])

  useEffect(() => {
    if (!open) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      setOpen(false)
      triggerRef.current?.focus()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open])

  const frame = `shrink-0 border-b border-line p-2 ${isCollapsed ? 'md:px-0' : ''}`
  if (!hasOtherChurches) {
    return (
      <div className={frame}>
        <ChurchHeader name={name} isCollapsed={isCollapsed} />
      </div>
    )
  }

  return (
    <div className={frame}>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((was) => !was)}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={
          isCollapsed ? `${name} · ${t('churchSwitcher.label')}` : undefined
        }
        title={isCollapsed ? name : undefined}
        className={`flex min-h-11 w-full items-center gap-2.5 rounded-lg px-1.5 text-left hover:bg-hover focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-focus aria-expanded:bg-selected md:min-h-10 ${
          isCollapsed ? 'md:justify-center' : ''
        }`}
        data-testid="church-switcher"
      >
        <ChurchAvatar name={name} />
        <span
          className={`min-w-0 flex-1 truncate text-sm font-medium text-fg ${isCollapsed ? 'md:hidden' : ''}`}
          data-testid="church-switcher-name"
        >
          {name}
        </span>
        <ChevronsUpDown
          strokeWidth={1.5}
          className={`h-4 w-4 shrink-0 text-fg-label ${isCollapsed ? 'md:hidden' : ''}`}
        />
      </button>
      {open &&
        place &&
        createPortal(
          <>
            <div
              className="fixed inset-0 z-[60]"
              onClick={() => setOpen(false)}
              aria-hidden="true"
            />
            <div
              role="dialog"
              aria-label={t('churchSwitcher.label')}
              className="fixed z-[61] rounded-[10px] border border-line bg-panel p-1 shadow-popover"
              style={place}
              data-testid="church-switcher-panel"
            >
              <ChurchSwitcherPanel currentId={current?.churchId ?? null} />
            </div>
          </>,
          document.body,
        )}
    </div>
  )
}
