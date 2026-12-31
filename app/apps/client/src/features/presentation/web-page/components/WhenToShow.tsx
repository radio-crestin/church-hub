import { Loader2 } from 'lucide-react'
import { useRef } from 'react'
import { useTranslation } from 'react-i18next'

import { ShowOnScreensButton } from './ShowOnScreensButton'
import { useJustChanged } from '../hooks/useJustChanged'
import { decideWhenToShow } from '../store/workedWebPage'
import type { WorkedWebPage } from '../types'
import { DOUBLE_PRESS_MS } from '../utils/doublePress'
import { glideFrom } from '../utils/glide'

const SIZE = 'h-14 px-6 @2xl:h-16'

/**
 * Over a page just opened to be shown, where it can't be missed: show it, or
 * set it up first, which moves Show to the top right. Gone from
 * sight, it still takes a second press for a moment: that one is not for the
 * page, which the church may see by then.
 */
export function WhenToShow({ page }: { page: WorkedWebPage }) {
  const { t } = useTranslation('presentation')
  const showRef = useRef<HTMLButtonElement>(null)
  const isAsked = page.isUndecided
  const justChanged = useJustChanged(isAsked, DOUBLE_PRESS_MS)
  if (!isAsked && !justChanged) return null
  const isLoading = page.status === 'loading'
  return (
    <div
      data-testid="web-page-when"
      className={`@container absolute inset-0 grid place-items-center rounded-lg transition-opacity duration-200 ease-out motion-reduce:transition-none ${isLoading ? 'bg-field' : 'bg-black/60'} ${isAsked ? '' : 'opacity-0'}`}
    >
      <div
        className={`relative flex w-72 flex-col gap-3 @2xl:w-auto @2xl:flex-row ${isAsked ? '' : 'invisible'}`}
      >
        <ShowOnScreensButton
          ref={showRef}
          page={page}
          className={`${SIZE} rounded-xl text-lg @2xl:px-10 @2xl:text-xl`}
        />
        <button
          type="button"
          data-testid="web-page-set-up"
          disabled={page.isWaiting}
          onClick={() => {
            glideFrom(showRef.current)
            decideWhenToShow()
          }}
          className={`${SIZE} shrink-0 rounded-xl bg-raised text-base font-medium text-fg shadow-[inset_0_0_0_1px_var(--color-line-strong)] transition-colors hover:bg-hover disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-focus`}
        >
          {t('webPage.setUpFirst')}
        </button>
        {isLoading && (
          <p
            role="status"
            className="absolute inset-x-0 top-full flex items-center justify-center gap-2 pt-3 text-center text-sm text-fg-body"
          >
            <Loader2
              size={16}
              strokeWidth={1.5}
              className="shrink-0 animate-spin"
              aria-hidden
            />
            {page.isWaiting ? t('webPage.waiting') : t('webPage.loading')}
          </p>
        )}
      </div>
    </div>
  )
}
