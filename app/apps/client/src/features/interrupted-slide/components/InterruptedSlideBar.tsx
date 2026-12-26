import { X } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { formatClockTime } from '~/features/presentation/utils/formatClockTime'
import { Button } from '~/ui/button'
import { InterruptedSlidePicture } from './InterruptedSlidePicture'
import { useDismissInterruptedSlide } from '../hooks/useDismissInterruptedSlide'
import { useInterruptedSlide } from '../hooks/useInterruptedSlide'
import { useResumeInterruptedSlide } from '../hooks/useResumeInterruptedSlide'
import type { InterruptedSlide } from '../types'
import { interruptedSlideName } from '../utils/interruptedSlideName'

/**
 * Above every page after Church Hub stopped in the middle of a service: the
 * slide that was on the screens, and one press to put it back. Nothing goes
 * up by itself; the bar leaves once anything is shown again, or dismissed.
 */
export function InterruptedSlideBar() {
  const slide = useInterruptedSlide()
  return slide && <SlideBar slide={slide} />
}

function SlideBar({ slide }: { slide: InterruptedSlide }) {
  const { t } = useTranslation([
    'presentation',
    'gallery',
    'schedules',
    'countdown',
  ])
  const resume = useResumeInterruptedSlide(slide)
  const dismiss = useDismissInterruptedSlide()
  const isBusy = resume.isPending || dismiss.isPending
  const shownAt = t('interrupted.shownAt', {
    time: formatClockTime(new Date(slide.shownAt)),
  })

  return (
    <section
      aria-label={t('interrupted.label')}
      data-testid="interrupted-slide"
      className="mx-3 mt-3 flex shrink-0 flex-col gap-3 rounded-lg border border-line bg-panel p-2 sm:mx-4 sm:flex-row sm:items-center md:mx-6"
    >
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <InterruptedSlidePicture slide={slide} />
        <div className="min-w-0 flex-1 text-sm">
          <p
            data-testid="interrupted-slide-name"
            className="truncate font-medium text-fg"
          >
            {interruptedSlideName(slide.content, t)}
          </p>
          {slide.schedule && (
            <p className="truncate text-fg-body">{slide.schedule.title}</p>
          )}
          <p className="text-fg-label">{shownAt}</p>
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        <Button
          className="flex-1 sm:flex-none"
          onClick={() => resume.mutate()}
          disabled={isBusy}
          data-testid="interrupted-slide-resume"
        >
          {t('interrupted.putBack')}
        </Button>
        <Button
          variant="ghost"
          size="icon"
          onClick={() => dismiss.mutate()}
          disabled={isBusy}
          aria-label={t('interrupted.dismiss')}
          data-tooltip={t('interrupted.dismiss')}
          data-testid="interrupted-slide-dismiss"
        >
          <X size={16} strokeWidth={1.5} />
        </Button>
      </div>
    </section>
  )
}
