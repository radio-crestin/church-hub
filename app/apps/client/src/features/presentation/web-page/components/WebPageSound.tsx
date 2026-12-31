import { Volume1, Volume2, VolumeX } from 'lucide-react'
import { type PointerEvent, useRef } from 'react'
import { useTranslation } from 'react-i18next'

import { createPagePortal } from '~/features/kept-pages/service/createPagePortal'
import { useHeldVolume } from '~/hooks/useHeldVolume'
import { useMediaQuery } from '~/hooks/useMediaQuery'
import { useAnchoredPopover } from '~/ui/popover'
import { Slider } from '~/ui/slider'
import { useWebPageActions } from '../hooks/useWebPageActions'
import type { OpenWebPage } from '../types'

/** The slider's panel, and the room kept around it. */
const WIDTH = 216
const TOUCH_WIDTH = 300
const GAP = 8

/** Where a page is heard again whose volume was found at 0. */
const QUIET = 50

interface WebPageSoundProps {
  page: OpenWebPage
  iconSize: number
  className: string
  buttonClassName: string
}

/**
 * A page's sound: a press turns it off or on, and a mouse resting there (or the
 * keyboard's focus) opens how loud it is. Where nothing rests, that stands
 * beside the button in figures, and a tap on them opens it.
 */
export function WebPageSound({
  page,
  iconSize,
  className,
  buttonClassName,
}: WebPageSoundProps) {
  const { t } = useTranslation('presentation')
  const { act } = useWebPageActions()
  const { id, muted, volume } = page
  const canRest = useMediaQuery('(hover: hover) and (pointer: fine)')
  const { anchor, buttonRef, panelRef, buttonProps, panelProps } =
    useAnchoredPopover({ hover: canRest, sharesEscape: true })
  const lastHeard = useRef(volume || QUIET)
  const { shown, move, release } = useHeldVolume(
    muted ? 0 : volume,
    (percent) =>
      // What goes wrong is said in a toast (useWebPageActions).
      act.mutateAsync({ id, action: 'volume', percent }).catch(() => {}),
  )

  const isSilent = shown === 0
  const press = () => {
    if (isSilent && volume === 0) {
      act.mutate({ id, action: 'volume', percent: lastHeard.current })
    } else act.mutate({ id, action: 'mute', muted: !isSilent })
  }
  const settle = (percent: number) => {
    if (percent > 0) lastHeard.current = percent
    release(percent)
  }

  const Icon = isSilent ? VolumeX : shown <= QUIET ? Volume1 : Volume2
  const width = canRest ? WIDTH : TOUCH_WIDTH
  const percent = `${shown}%`
  return (
    <div className={className}>
      <button
        type="button"
        {...(canRest ? { ...buttonProps, ref: buttonRef } : {})}
        aria-label={isSilent ? t('webPage.unmute') : t('webPage.mute')}
        aria-pressed={isSilent}
        onClick={press}
        data-testid="web-page-sound"
        className={buttonClassName}
      >
        <Icon size={iconSize} strokeWidth={1.5} />
      </button>
      {!canRest && (
        <button
          type="button"
          ref={buttonRef}
          {...buttonProps}
          aria-label={`${t('webPage.volume')}: ${percent}`}
          aria-expanded={anchor !== null}
          data-testid="web-page-volume-open"
          className="flex h-12 w-11 shrink-0 items-center justify-center rounded-[10px] text-sm font-medium tabular-nums text-fg focus:outline-none focus-visible:ring-2 focus-visible:ring-focus aria-expanded:bg-selected"
        >
          {percent}
        </button>
      )}
      {anchor &&
        createPagePortal(
          <div
            ref={panelRef}
            {...panelProps}
            onPointerDownCapture={leaveKeyboard}
            role="dialog"
            aria-label={t('webPage.volume')}
            data-testid="web-page-volume"
            className="fixed z-50 rounded-[10px] border border-line bg-panel px-3 py-2 shadow-popover"
            style={{
              width: Math.min(width, window.innerWidth - GAP * 2),
              left: Math.max(
                GAP,
                Math.min(
                  anchor.left + anchor.width / 2 - width / 2,
                  window.innerWidth - width - GAP,
                ),
              ),
              top: anchor.bottom + GAP,
            }}
          >
            {/* Its arrows are no shortcut of the app's: Next, Previous. */}
            <div
              onKeyDown={(event) => {
                if (event.key !== 'Tab') event.stopPropagation()
              }}
            >
              <Slider
                value={[shown]}
                step={5}
                onValueChange={([next]) => move(next)}
                onValueCommit={([next]) => settle(next)}
                formatValue={(value) => `${value}%`}
                ariaValueText={percent}
                label={t('webPage.volume')}
                testId="web-page-volume-slider"
                size={canRest ? 'default' : 'touch'}
              />
            </div>
          </div>,
          document.body,
        )}
    </div>
  )
}

/**
 * A mouse that moved the slider leaves the keyboard where it was: what one goes
 * on typing in the page is no shortcut of the app's.
 */
function leaveKeyboard({ pointerType, currentTarget }: PointerEvent) {
  if (pointerType !== 'mouse') return
  const had = document.activeElement
  const giveBack = () => {
    if (had instanceof HTMLElement && had !== document.body) {
      had.focus({ preventScroll: true })
    } else {
      currentTarget.querySelector('input')?.blur()
    }
  }
  window.addEventListener('pointerup', giveBack, { once: true })
}
