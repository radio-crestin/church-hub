import { Timer } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import type { ScheduleItem } from '~/features/schedules/types'
import type { PresentedScheduleInfo } from '~/features/schedules/utils/presentedScheduleInfo'

interface CountdownStepRowProps {
  item: ScheduleItem
  presentedInfo: PresentedScheduleInfo | null
  /** Where this item sits in the presentation's running order. */
  itemStartFlatIndex: number
  highlightedRef?: React.RefObject<HTMLButtonElement | null>
  onClick?: (item: ScheduleItem) => void
}

/** A countdown's own slide, as the one step of its item. */
export function CountdownStepRow({
  item,
  presentedInfo,
  itemStartFlatIndex,
  highlightedRef,
  onClick,
}: CountdownStepRowProps) {
  const { t } = useTranslation('countdown')
  // Its message after zero is shown from the same step.
  const isPresented = presentedInfo?.scheduleItemIndex === itemStartFlatIndex

  return (
    <button
      ref={isPresented ? highlightedRef : null}
      type="button"
      data-testid={`schedule-sub-item-${itemStartFlatIndex}`}
      onClick={() => onClick?.(item)}
      className={`flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left transition-colors ${
        isPresented
          ? 'bg-live-tint ring-1 ring-inset ring-live'
          : 'hover:bg-hover'
      }`}
    >
      <Timer
        size={16}
        strokeWidth={1.5}
        className={`shrink-0 ${isPresented ? 'text-fg-label' : 'text-fg-hint'}`}
      />
      <span className={`text-sm ${isPresented ? 'text-fg' : 'text-fg-body'}`}>
        {t('row.show')}
      </span>
    </button>
  )
}
