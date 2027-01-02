import { Monitor, MonitorOff } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { isMobile } from '~/config'
import { createPagePortal } from '~/features/kept-pages/service/createPagePortal'
import { useAnchoredPopover } from '~/ui/popover'
import { ReconnectToPc } from './ReconnectToPc'
import { isPhoneWithoutPc } from '../service/appRuntime'
import { usePcSearch } from '../service/pcSearch'

/** The popover's width, and the room kept between it and the icon. */
const WIDTH = 288
const GAP = 8

/**
 * A quiet sign in the phone app's title row while the phone runs its own
 * copy of the church: the church computer is being looked for, or is off.
 * Tapped, it says what that means, and looks for an off one again. Nothing
 * once the app runs on the computer. A phone paired by code, which keeps
 * no copy, shows it only while it looks.
 */
export function ChurchPcStatus() {
  const { t } = useTranslation('common')
  const { anchor, toggle, buttonRef, panelRef } = useAnchoredPopover()
  const search = usePcSearch()
  const isLooking = search === 'looking'
  const hasOwnCopy = isPhoneWithoutPc()
  // With no copy here, an away computer is said in a notice (PcAwayNotice).
  if (!hasOwnCopy && !(isMobile() && isLooking)) return null
  const state = isLooking ? 'looking' : 'off'
  const label = t(`churchPc.${state}.title`)
  const Icon = isLooking ? Monitor : MonitorOff

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        data-testid={`church-pc-${state}`}
        aria-label={label}
        aria-expanded={anchor !== null}
        onClick={toggle}
        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-fg-label transition-colors hover:bg-hover hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus aria-expanded:bg-selected md:h-9 md:w-9"
      >
        <Icon strokeWidth={1.5} className="h-5 w-5" aria-hidden="true" />
      </button>
      {anchor &&
        createPagePortal(
          <div
            ref={panelRef}
            role="dialog"
            aria-label={label}
            data-any-server=""
            data-testid={`church-pc-${state}-details`}
            className="fixed z-50 flex flex-col items-start gap-2 rounded-[10px] border border-line bg-panel p-3 shadow-popover"
            style={{
              width: Math.min(WIDTH, window.innerWidth - GAP * 2),
              right: Math.max(GAP, window.innerWidth - anchor.right),
              top: anchor.bottom + GAP,
            }}
          >
            <p className="text-sm font-medium text-fg">{label}</p>
            <p className="text-sm text-fg-label">
              {t(`churchPc.${state}.${hasOwnCopy ? 'body' : 'waits'}`)}
            </p>
            {!isLooking && <ReconnectToPc size="sm" />}
          </div>,
          document.body,
        )}
    </>
  )
}
