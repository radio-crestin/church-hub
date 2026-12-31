import { EyeOff, Loader2 } from 'lucide-react'
import { useLayoutEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'

import { KeyboardShortcutBadge } from '~/ui/kbd'
import { ShowOnScreensButton } from './ShowOnScreensButton'
import { useJustChanged } from '../hooks/useJustChanged'
import type { WorkedWebPage } from '../types'
import { DOUBLE_PRESS_MS } from '../utils/doublePress'
import { glideHere } from '../utils/glide'

interface PageOnScreensButtonProps {
  page: WorkedWebPage
  onHide: () => void
  isHiding: boolean
  className: string
}

/**
 * The page's one button at the top right: puts it on the screens and takes it
 * off, saying which. It glides here from the middle of a page to be set up
 * first. Both in one place, a hurried second press would undo the first: for a
 * moment after each it takes none (Escape hides at once all the same).
 */
export function PageOnScreensButton({
  page,
  onHide,
  isHiding,
  className,
}: PageOnScreensButtonProps) {
  const { t } = useTranslation('presentation')
  const boxRef = useRef<HTMLSpanElement>(null)
  const justChanged = useJustChanged(page.isOnScreens, DOUBLE_PRESS_MS)
  useLayoutEffect(() => {
    if (boxRef.current) glideHere(boxRef.current)
  }, [])
  return (
    <span ref={boxRef} className="relative z-10 flex shrink-0 rounded-lg">
      {page.isOnScreens ? (
        <button
          type="button"
          data-testid="web-page-hide"
          disabled={isHiding || justChanged}
          onClick={onHide}
          className={`flex items-center justify-center gap-2 rounded-lg bg-raised text-sm font-medium text-fg shadow-[inset_0_0_0_1px_var(--color-line-strong)] transition-colors hover:bg-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-focus ${isHiding ? 'opacity-50' : ''} ${className}`}
        >
          {isHiding ? (
            <Loader2 strokeWidth={1.5} className="size-[1.25em] animate-spin" />
          ) : (
            <EyeOff strokeWidth={1.5} className="size-[1.25em]" />
          )}
          {t('webPage.hide')}
          <span className="hidden lg:flex">
            <KeyboardShortcutBadge shortcut="Escape" />
          </span>
        </button>
      ) : (
        <ShowOnScreensButton
          page={page}
          isHeld={justChanged}
          className={`rounded-lg text-sm ${className}`}
        />
      )}
    </span>
  )
}
