import { Loader2, RefreshCw } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { getCurrentPlatform } from '~/features/presentation/utils/platform'
import { useDelayedFlag } from '~/hooks/useDelayedFlag'
import { Button } from '~/ui/button'
import { createLogger } from '~/utils/logger'
import { SourceGroup } from './SourceGroup'
import {
  type CaptureSource,
  listCaptureSources,
} from '../service/nativeCapture'

const logger = createLogger('app:screen-share:picker')

/** The list usually arrives in a blink: the spinner shows only if it doesn't. */
const SHOW_SPINNER_AFTER_MS = 300

interface SourcePickerDialogProps {
  isOpen: boolean
  onClose: () => void
  onPick: (sourceId: string) => void
}

/**
 * The desktop app's picker: every screen and window, listed at once, each
 * preview appearing as soon as it is captured.
 */
export function SourcePickerDialog({
  isOpen,
  onClose,
  onPick,
}: SourcePickerDialogProps) {
  const { t } = useTranslation(['presentation', 'common'])
  const dialogRef = useRef<HTMLDialogElement>(null)
  const [sources, setSources] = useState<CaptureSource[] | null>(null)
  const [thumbnails, setThumbnails] = useState<Record<string, string | null>>(
    {},
  )
  const [failed, setFailed] = useState(false)
  // Previews from an earlier listing (before a refresh or a close) are dropped.
  const listing = useRef(0)
  const showSpinner = useDelayedFlag(sources === null, SHOW_SPINNER_AFTER_MS)

  const load = useCallback(async () => {
    const current = ++listing.current
    setSources(null)
    setThumbnails({})
    setFailed(false)
    try {
      const listed = await listCaptureSources(({ id, url }) => {
        if (listing.current !== current) return
        setThumbnails((shown) => ({ ...shown, [id]: url }))
      })
      if (listing.current === current) setSources(listed)
    } catch (error) {
      logger.error('Could not list capture sources', error)
      if (listing.current !== current) return
      setFailed(true)
      setSources([])
    }
  }, [])

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    if (isOpen) {
      dialog.showModal()
      void load()
    } else {
      listing.current++
      dialog.close()
    }
  }, [isOpen, load])

  const screens = sources?.filter((s) => s.kind === 'monitor') ?? []
  const windows = sources?.filter((s) => s.kind === 'window') ?? []
  const noPreviews =
    !!sources?.length && sources.every((s) => thumbnails[s.id] === null)

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="screen-share-picker-title"
      className="fixed inset-0 m-auto p-0 rounded-xl border border-line shadow-popover backdrop:bg-black/50 bg-panel w-[min(56rem,calc(100vw-1rem))] max-h-[calc(100vh-2rem)]"
      onClose={onClose}
    >
      <div className="flex flex-col max-h-[calc(100vh-2rem)]">
        <div className="flex items-center justify-between gap-2 p-4 border-b border-line">
          <h2
            id="screen-share-picker-title"
            className="text-base font-semibold text-fg"
          >
            {t('presentation:controlRoom.screenShare.picker.title')}
          </h2>
          <Button
            variant="ghost"
            onClick={() => void load()}
            disabled={sources === null}
            aria-label={t(
              'presentation:controlRoom.screenShare.picker.refresh',
            )}
            className="gap-2"
          >
            <RefreshCw size={16} strokeWidth={1.5} />
            <span className="hidden sm:inline">
              {t('presentation:controlRoom.screenShare.picker.refresh')}
            </span>
          </Button>
        </div>

        <div className="overflow-y-auto p-4 flex flex-col gap-6">
          {sources === null ? (
            <div className="flex items-center justify-center gap-2 py-12 text-fg-hint">
              {showSpinner && (
                <>
                  <Loader2
                    size={16}
                    strokeWidth={1.5}
                    className="animate-spin"
                  />
                  {t('presentation:controlRoom.screenShare.picker.loading')}
                </>
              )}
            </div>
          ) : sources.length === 0 ? (
            <p className="py-12 text-center text-fg-hint">
              {t(
                failed
                  ? 'presentation:controlRoom.screenShare.picker.error'
                  : 'presentation:controlRoom.screenShare.picker.empty',
              )}
            </p>
          ) : (
            <>
              {noPreviews && getCurrentPlatform() === 'macos' && (
                <p className="text-sm text-fg-body">
                  {t(
                    'presentation:controlRoom.screenShare.picker.permissionHint',
                  )}
                </p>
              )}
              <SourceGroup
                title={t('presentation:controlRoom.screenShare.picker.screens')}
                sources={screens}
                thumbnails={thumbnails}
                onPick={onPick}
              />
              <SourceGroup
                title={t('presentation:controlRoom.screenShare.picker.windows')}
                sources={windows}
                thumbnails={thumbnails}
                onPick={onPick}
              />
            </>
          )}
        </div>

        <div className="flex items-center justify-end gap-4 p-4 border-t border-line">
          {getCurrentPlatform() === 'linux' && (
            <p className="mr-auto text-sm text-fg-hint">
              {t('presentation:controlRoom.screenShare.picker.linuxHint')}
            </p>
          )}
          <Button variant="secondary" onClick={onClose}>
            {t('common:buttons.cancel')}
          </Button>
        </div>
      </div>
    </dialog>
  )
}
