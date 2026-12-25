import { MonitorOff } from 'lucide-react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'

import { isMobile } from '~/config'
import { useAnchoredPopover } from '~/ui/popover'
import { ReconnectToPc } from './ReconnectToPc'
import { getAppRuntime } from '../service/appRuntime'

/** The popover's width, and the room kept between it and the icon. */
const WIDTH = 288
const GAP = 8

/**
 * A quiet sign in the phone app's title row while the church computer is
 * off and the phone runs its own copy of the church: tapped, it says what
 * that means, and looks for the computer again. Nothing while it is on.
 */
export function ChurchPcStatus() {
  const { t } = useTranslation('common')
  const { anchor, toggle, buttonRef, panelRef } = useAnchoredPopover()
  if (!isMobile() || getAppRuntime() !== 'browser') return null
  const label = t('churchPc.off.title')

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        data-testid="church-pc-off"
        aria-label={label}
        aria-expanded={anchor !== null}
        onClick={toggle}
        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-fg-label transition-colors hover:bg-hover hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus aria-expanded:bg-selected md:h-9 md:w-9"
      >
        <MonitorOff strokeWidth={1.5} className="h-5 w-5" aria-hidden="true" />
      </button>
      {anchor &&
        createPortal(
          <div
            ref={panelRef}
            role="dialog"
            aria-label={label}
            data-testid="church-pc-off-details"
            className="fixed z-50 flex flex-col items-start gap-2 rounded-[10px] border border-line bg-panel p-3 shadow-popover"
            style={{
              width: Math.min(WIDTH, window.innerWidth - GAP * 2),
              right: Math.max(GAP, window.innerWidth - anchor.right),
              top: anchor.bottom + GAP,
            }}
          >
            <p className="text-sm font-medium text-fg">{label}</p>
            <p className="text-sm text-fg-label">{t('churchPc.off.body')}</p>
            <ReconnectToPc size="sm" />
          </div>,
          document.body,
        )}
    </>
  )
}
