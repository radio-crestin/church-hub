import { Volume1, Volume2, VolumeX } from 'lucide-react'
import {
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
  useRef,
} from 'react'
import { useTranslation } from 'react-i18next'

import { createPagePortal } from '~/features/kept-pages/service/createPagePortal'
import { useHeldVolume } from '~/hooks/useHeldVolume'
import { useMediaQuery } from '~/hooks/useMediaQuery'
import { useAnchoredPopover } from '~/ui/popover'
import { Slider } from '~/ui/slider'
import { useWebPageActions } from '../hooks/useWebPageActions'
import type { OpenWebPage } from '../types'

/** The slider's panel, at its tallest, and the room kept around it. */
const WIDTH = 216
const TOUCH_WIDTH = 300
const HEIGHT = 64
const GAP = 8

const STEP = 5
const ARROWS: Record<string, number> = {
  ArrowLeft: -STEP,
  ArrowDown: -STEP,
  ArrowRight: STEP,
  ArrowUp: STEP,
}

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
  const {
    anchor,
    toggle,
    close,
    buttonRef,
    panelRef,
    buttonProps,
    panelProps,
  } = useAnchoredPopover({ hover: true, sharesEscape: true })
  const pressRef = useRef<HTMLButtonElement | null>(null)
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

  // While it is open its arrows are the volume's from the button too, and no
  // shortcut of the app's: Next, Previous.
  const turn = (event: KeyboardEvent) => {
    const by = ARROWS[event.key]
    if (!anchor || !by) return
    event.preventDefault()
    event.stopPropagation()
    const next = Math.max(0, Math.min(100, shown + by))
    move(next)
    settle(next)
  }

  // The tap that puts the slider away is no click in the page the church sees;
  // on the sound button it is a press all the same.
  const putAway = ({ clientX, clientY }: MouseEvent) => {
    close()
    const box = pressRef.current?.getBoundingClientRect()
    if (!box) return
    const isPress =
      clientX >= box.left &&
      clientX <= box.right &&
      clientY >= box.top &&
      clientY <= box.bottom
    if (isPress) press()
  }

  const Icon = isSilent ? VolumeX : shown <= QUIET ? Volume1 : Volume2
  const width = canRest ? WIDTH : TOUCH_WIDTH
  const percent = `${shown}%`
  return (
    <div className={className} onKeyDown={turn}>
      <button
        type="button"
        {...(canRest
          ? {
              ...buttonProps,
              ref: buttonRef,
              // Open, it takes the place of the button's tooltip.
              'aria-haspopup': 'dialog' as const,
              'aria-expanded': anchor !== null,
            }
          : { ref: pressRef })}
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
          // A key that finds it open leaves it open.
          onClick={(event) => {
            if (event.detail > 0) buttonProps.onClick?.()
            else if (!anchor) toggle()
          }}
          aria-label={`${t('webPage.volume')}: ${percent}`}
          aria-haspopup="dialog"
          aria-expanded={anchor !== null}
          data-testid="web-page-volume-open"
          className="flex w-11 shrink-0 items-center justify-center self-stretch rounded-[inherit] text-sm font-medium tabular-nums text-fg focus:outline-none focus-visible:ring-2 focus-visible:ring-focus aria-expanded:bg-selected"
        >
          {percent}
        </button>
      )}
      {anchor &&
        createPagePortal(
          <>
            {!canRest && (
              <div
                className="fixed inset-0 z-50 touch-none"
                data-testid="web-page-volume-outside"
                aria-hidden
                // Kept from the popover, which would close it under the finger.
                onPointerDown={(event) => event.stopPropagation()}
                onClick={putAway}
              />
            )}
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
                ...(anchor.bottom + GAP + HEIGHT <= window.innerHeight
                  ? { top: anchor.bottom + GAP }
                  : { bottom: window.innerHeight - anchor.top + GAP }),
              }}
            >
              <div
                onKeyDown={(event) => {
                  if (event.key !== 'Tab') event.stopPropagation()
                }}
              >
                <Slider
                  value={[shown]}
                  step={STEP}
                  onValueChange={([next]) => move(next)}
                  onValueCommit={([next]) => settle(next)}
                  formatValue={(value) => `${value}%`}
                  ariaValueText={percent}
                  label={t('webPage.volume')}
                  testId="web-page-volume-slider"
                  size={canRest ? 'default' : 'touch'}
                />
              </div>
            </div>
          </>,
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
