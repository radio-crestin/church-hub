import { MonitorOff } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import type { ScheduleItem } from '../../types'
import type { PresentedScheduleInfo } from '../../utils/presentedScheduleInfo'

interface BlankScreenRowProps {
  item: ScheduleItem
  presentedInfo: PresentedScheduleInfo | null
  /** Where this item sits in the presentation's running order. */
  itemStartFlatIndex: number
  highlightedRef?: React.RefObject<HTMLButtonElement | null>
  onClick?: (item: ScheduleItem) => void
}

/** A blank screen's one step: a tap leaves the screens empty. */
export function BlankScreenRow({
  item,
  presentedInfo,
  itemStartFlatIndex,
  highlightedRef,
  onClick,
}: BlankScreenRowProps) {
  const { t } = useTranslation('schedules')
  const isPresented =
    presentedInfo?.type === 'scene' &&
    presentedInfo.scheduleItemIndex === itemStartFlatIndex

  return (
    <button
      ref={isPresented ? highlightedRef : null}
      type="button"
      data-testid={`schedule-sub-item-${itemStartFlatIndex}`}
      onClick={() => onClick?.(item)}
      className={`flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left transition-colors ${
        isPresented
          ? 'bg-live-tint ring-1 ring-inset ring-live'
          : 'hover:bg-hover'
      }`}
    >
      <MonitorOff
        size={16}
        strokeWidth={1.5}
        className={`shrink-0 ${isPresented ? 'text-fg-label' : 'text-fg-hint'}`}
      />
      <span className={`text-sm ${isPresented ? 'text-fg' : 'text-fg-body'}`}>
        {t('slideTemplates.blank')}
      </span>
    </button>
  )
}
