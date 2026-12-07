import { Maximize, Minimize } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

/** The button shows this long after the last touch or mouse move. */
const SHOWN_MS = 3000

/**
 * Full screen for the viewer, where the browser allows it (not iPhones):
 * out of sight until the viewer touches the screen or moves the mouse.
 */
export function FullscreenButton() {
  const { t } = useTranslation('publicApp')
  const [shown, setShown] = useState(false)
  const [isFullscreen, setIsFullscreen] = useState(false)

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined
    const show = () => {
      setShown(true)
      clearTimeout(timer)
      timer = setTimeout(() => setShown(false), SHOWN_MS)
    }
    const follow = () => setIsFullscreen(!!document.fullscreenElement)
    window.addEventListener('pointermove', show)
    window.addEventListener('pointerdown', show)
    document.addEventListener('fullscreenchange', follow)
    return () => {
      clearTimeout(timer)
      window.removeEventListener('pointermove', show)
      window.removeEventListener('pointerdown', show)
      document.removeEventListener('fullscreenchange', follow)
    }
  }, [])

  if (!document.fullscreenEnabled) return null
  const label = t(isFullscreen ? 'watch.exitFullscreen' : 'watch.fullscreen')
  const toggle = () =>
    void (
      isFullscreen
        ? document.exitFullscreen()
        : document.documentElement.requestFullscreen()
    ).catch(() => {})

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={label}
      title={label}
      className={`fixed right-0 top-0 z-10 m-3 mt-[max(0.75rem,env(safe-area-inset-top))] flex h-11 w-11 items-center justify-center rounded-lg border border-line bg-panel text-fg shadow-popover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus ${
        shown ? '' : 'pointer-events-none opacity-0 focus-visible:opacity-100'
      }`}
    >
      {isFullscreen ? (
        <Minimize size={16} strokeWidth={1.5} />
      ) : (
        <Maximize size={16} strokeWidth={1.5} />
      )}
    </button>
  )
}
