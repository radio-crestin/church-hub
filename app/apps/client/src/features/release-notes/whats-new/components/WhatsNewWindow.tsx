import { ExternalLink, X } from 'lucide-react'
import { type ReactNode, useEffect, useId, useRef } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import { WhatsNewVideo } from './WhatsNewVideo'
import type { WhatsNew } from '../hooks/useWhatsNew'

interface WhatsNewWindowProps {
  whatsNew: WhatsNew
  onClose: () => void
  /** What else an update has to say, in a box under the video. */
  children?: ReactNode
}

const RELEASES_URL = 'https://github.com/radio-crestin/church-hub/releases/tag'

/**
 * What's new in a version: its short changes beside the video that explains
 * them, and the way to its full release notes. A window over the app, the
 * whole screen on a phone.
 */
export function WhatsNewWindow({
  whatsNew: { version, language, highlights, videoSeconds },
  onClose,
  children,
}: WhatsNewWindowProps) {
  const { t } = useTranslation('releaseNotes')
  const titleId = useId()
  const dialogRef = useRef<HTMLDialogElement>(null)
  const doneRef = useRef<HTMLButtonElement>(null)
  // A press that starts and ends on the backdrop closes it.
  const pressedOutside = useRef(false)

  useEffect(() => {
    dialogRef.current?.showModal()
    // Else its first button, the ✕, has the focus.
    doneRef.current?.focus()
  }, [])

  const close = () => dialogRef.current?.close()
  const hasLeftColumn = videoSeconds !== null || Boolean(children)

  return (
    <dialog
      ref={dialogRef}
      onClose={onClose}
      onMouseDown={(event) => {
        pressedOutside.current = event.target === event.currentTarget
      }}
      onClick={(event) => {
        if (pressedOutside.current && event.target === event.currentTarget)
          close()
      }}
      aria-labelledby={titleId}
      data-testid="whats-new"
      className={`m-0 h-dvh max-h-none w-screen max-w-none bg-panel p-0 text-fg backdrop:bg-black/50 md:m-auto md:h-fit md:max-h-[calc(100dvh-2rem)] md:rounded-xl md:border md:border-line md:shadow-popover ${hasLeftColumn ? 'md:w-[min(62.5rem,calc(100vw-2rem))]' : 'md:w-[min(34rem,calc(100vw-2rem))]'}`}
    >
      <div className="flex h-full flex-col md:max-h-[inherit]">
        <header className="flex shrink-0 items-center justify-between gap-3 px-4 pb-3 pt-[max(0.75rem,env(safe-area-inset-top))] md:px-6 md:pb-4 md:pt-5">
          <h2 id={titleId} className="text-base font-semibold md:text-lg">
            {t('whatsNew.title', { version })}
          </h2>
          <button
            type="button"
            onClick={close}
            aria-label={t('whatsNew.close')}
            data-testid="whats-new-close"
            className="-mr-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-fg-label hover:bg-hover hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus md:h-8 md:w-8 touch:h-11 touch:w-11"
          >
            <X size={18} strokeWidth={1.5} aria-hidden />
          </button>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-5 md:px-6">
          {/* Its own height, not the window's: a low window scrolls it. */}
          <div
            className={
              hasLeftColumn
                ? 'grid gap-x-7 gap-y-4 lg:grid-cols-[minmax(0,35rem)_minmax(0,1fr)] lg:grid-rows-[auto_1fr]'
                : undefined
            }
          >
            {videoSeconds !== null && (
              <WhatsNewVideo
                key={`${version}-${language}`}
                source={`/api/whats-new/${version}/whats-new-${language}`}
                seconds={videoSeconds}
              />
            )}
            <ul
              className={`divide-y divide-line ${hasLeftColumn ? 'lg:col-start-2 lg:row-span-2 lg:row-start-1' : ''}`}
            >
              {highlights.map(({ title, text }) => (
                <li key={title} className="py-3 first:pt-0 last:pb-0">
                  <h3 className="text-sm font-semibold">{title}</h3>
                  <p className="mt-0.5 text-sm text-fg-label">{text}</p>
                </li>
              ))}
            </ul>
            {children && (
              <div className="self-start rounded-[10px] border border-line p-3.5 lg:col-start-1">
                {children}
              </div>
            )}
          </div>
        </div>

        <footer className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-line px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 md:px-6">
          <a
            href={`${RELEASES_URL}/v${version}`}
            target="_blank"
            rel="noopener noreferrer"
            data-testid="whats-new-full-notes"
            className="flex min-h-9 items-center gap-2 rounded text-sm font-medium text-focus hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus touch:min-h-11"
          >
            <ExternalLink size={14} strokeWidth={1.75} aria-hidden />
            {t('whatsNew.fullNotes')}
          </a>
          <Button ref={doneRef} onClick={close} data-testid="whats-new-done">
            {t('whatsNew.done')}
          </Button>
        </footer>
      </div>
    </dialog>
  )
}
