import { EyeOff, Loader2, MonitorUp } from 'lucide-react'
import { useLayoutEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'

import { KeyboardShortcutBadge } from '~/ui/kbd'
import { useShowPage } from '../hooks/useShowPage'
import type { SectionDraft } from '../section/hooks/useSectionDraft'
import type { WorkedWebPage } from '../types'
import { pressOnce } from '../utils/doublePress'
import { glideHere } from '../utils/glide'

interface PageOnScreensButtonProps {
  page: WorkedWebPage
  onHide: () => void
  isHiding: boolean
  /** What it does changed a moment ago: it takes no press yet. */
  isHeld: boolean
  /** The section being chosen: Show takes it along. */
  draft: SectionDraft
  className: string
}

const LOOKS = {
  show: 'bg-primary text-white hover:bg-primary/90',
  hide: 'bg-raised text-fg shadow-[inset_0_0_0_1px_var(--color-line-strong)] hover:bg-hover',
}

/**
 * The page's one button at the top right: puts it on the screens and takes it
 * off, saying which. It glides here from the middle of a page to be set up
 * first. It is one element through all of it and never `disabled`, which would
 * let go of the keyboard: a second Enter would then be the app's own Show.
 */
export function PageOnScreensButton({
  page,
  onHide,
  isHiding,
  isHeld,
  draft,
  className,
}: PageOnScreensButtonProps) {
  const { t } = useTranslation('presentation')
  const buttonRef = useRef<HTMLButtonElement>(null)
  const { show, isBusy: isShowing } = useShowPage(page)
  const does = page.isOnScreens ? 'hide' : 'show'
  const isBusy = page.isOnScreens ? isHiding : isShowing || draft.isSaving
  const isOff = isBusy || page.status === 'failed'
  useLayoutEffect(() => {
    if (buttonRef.current) glideHere(buttonRef.current)
  }, [])
  const Icon = page.isOnScreens ? EyeOff : MonitorUp
  return (
    <button
      ref={buttonRef}
      type="button"
      data-testid={`web-page-${does}`}
      aria-disabled={isOff || isHeld}
      onKeyDown={pressOnce}
      onClick={() => {
        if (isOff || isHeld) return
        if (page.isOnScreens) onHide()
        else draft.settle(show)
      }}
      className={`relative z-10 flex shrink-0 items-center justify-center gap-2 rounded-lg text-sm font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-focus ${LOOKS[does]} ${isOff ? 'opacity-50' : ''} ${className}`}
    >
      {isBusy ? (
        <Loader2 size={18} strokeWidth={1.5} className="animate-spin" />
      ) : (
        <Icon size={18} strokeWidth={1.5} />
      )}
      {t(`webPage.${does}`)}
      {page.isOnScreens && !draft.isSelecting && (
        <span className="hidden @2xl:flex">
          <KeyboardShortcutBadge shortcut="Escape" />
        </span>
      )}
    </button>
  )
}
