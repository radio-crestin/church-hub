import { Loader2 } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useSchedule } from '~/features/schedules/hooks/useSchedule'
import { DeckEditor } from './DeckEditor'
import type { SlideDeck } from '../../types'
import { deckFirstText } from '../../utils/deckFirstText'
import { useDeckAddress } from '../hooks/useDeckAddress'
import { useDeckItem } from '../hooks/useDeckItem'

interface DeckEditorPageProps {
  scheduleId: number
  /** The item in the address (findDeckItem). */
  itemName: string
  /** The slide open first. */
  slideIndex: number
  onBack: () => void
}

/** The editor page of a presentation's Slides item, once its deck has loaded. */
export function DeckEditorPage({
  scheduleId,
  itemName,
  slideIndex,
  onBack,
}: DeckEditorPageProps) {
  const { t } = useTranslation('schedules')
  const { data: schedule, isLoading } = useSchedule(scheduleId)
  const { item, isLooking } = useDeckItem(schedule?.items, itemName)
  const [openSlide, setOpenSlide] = useState(slideIndex)
  const [timesLoaded, setTimesLoaded] = useState(1)
  useDeckAddress(schedule, item, openSlide)

  if (isLoading || isLooking) {
    return (
      <div className="flex h-full items-center justify-center">
        <Loader2 className="animate-spin text-fg-hint" strokeWidth={1.5} />
      </div>
    )
  }
  if (!item) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 text-sm text-fg-label">
        <p>{t('deckEditor.notFound')}</p>
        <button
          type="button"
          onClick={onBack}
          className="text-focus hover:underline"
        >
          {t('deckEditor.back')}
        </button>
      </div>
    )
  }
  const deck = item.itemConfig as SlideDeck
  return (
    <div className="h-full min-h-0">
      <DeckEditor
        // Loaded once: later saves come from here, not back into it.
        key={`${item.id}-${timesLoaded}`}
        scheduleId={scheduleId}
        itemId={item.id}
        title={deckFirstText(deck) || t('slidesDeck.title')}
        presentationTitle={schedule?.title || t('deckEditor.presentation')}
        initialDeck={deck}
        initialSlideIndex={openSlide}
        onSlideOpen={setOpenSlide}
        onChangedElsewhere={() => setTimesLoaded((times) => times + 1)}
        onBack={onBack}
      />
    </div>
  )
}
