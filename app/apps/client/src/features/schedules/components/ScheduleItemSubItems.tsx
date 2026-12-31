import { CountdownStepRow } from '~/features/countdown/components/CountdownStepRow'
import { DeckSlideRows } from '~/features/slides-deck/components/DeckSlideRows'
import { useOpenDeckEditor } from '~/features/slides-deck/hooks/useOpenDeckEditor'
import type { SlideDeck } from '~/features/slides-deck/types'
import { NestedScheduleItems } from './NestedScheduleItems'
import { ScheduleAnnouncementSlideRow } from './ScheduleAnnouncementSlideRow'
import { ScheduleBiblePassageVerseList } from './ScheduleBiblePassageVerseList'
import { ScheduleSceneSlideRow } from './ScheduleSceneSlideRow'
import { ScheduleSongSlideList } from './ScheduleSongSlideList'
import { ScheduleVerseteTineriEntryList } from './ScheduleVerseteTineriEntryList'
import { isBackgroundVideo } from '../media-items/isBackgroundVideo'
import { isRandomItem } from '../media-items/isRandomItem'
import { MusicPlayRow } from '../media-items/MusicPlayRow'
import { RepickButton } from '../media-items/RepickButton'
import { VideoStepRow } from '../media-items/VideoStepRow'
import { BlankScreenRow } from '../notes/components/BlankScreenRow'
import { isBlankScreen } from '../notes/utils/isBlankScreen'
import type { ScheduleItem } from '../types'
import type { PresentedScheduleInfo } from '../utils/presentedScheduleInfo'
import { countScheduleItemSteps } from '../utils/scheduleFlatItems'

interface ScheduleItemSubItemsProps {
  item: ScheduleItem
  presentedInfo: PresentedScheduleInfo | null
  /** Where this item starts in the program's flat run. */
  itemStartFlatIndex: number
  /** Attached to the presented row so the list can scroll it into view. */
  highlightedRef?: React.RefObject<HTMLButtonElement | null>
  onSlideClick: (item: ScheduleItem, slideIndex: number) => void
  onVerseClick: (item: ScheduleItem, verseIndex: number) => void
  onEntryClick: (item: ScheduleItem, entryIndex: number) => void
  onAnnouncementClick: (item: ScheduleItem) => void
  onSceneClick?: (item: ScheduleItem) => void
  onSingleStepClick?: (item: ScheduleItem) => void
  /** A Slides item's step (a slide's first, from its row). */
  onDeckStepClick?: (item: ScheduleItem, stepIndex: number) => void
}

/**
 * The presentable steps hiding inside one program item, whatever kind it is.
 * One place decides which sub-list a kind gets, so the program page and the
 * Programe panel can never drift apart.
 */
export function ScheduleItemSubItems(props: ScheduleItemSubItemsProps) {
  if (!isRandomItem(props.item)) return <ItemSteps {...props} />
  return (
    <>
      <RepickButton scheduleId={props.item.scheduleId} />
      <ItemSteps {...props} />
    </>
  )
}

function ItemSteps({
  item,
  presentedInfo,
  itemStartFlatIndex,
  highlightedRef,
  onSlideClick,
  onVerseClick,
  onEntryClick,
  onAnnouncementClick,
  onSceneClick,
  onSingleStepClick,
  onDeckStepClick,
}: ScheduleItemSubItemsProps) {
  const openDeckEditor = useOpenDeckEditor()
  if (item.itemType === 'song') {
    return (
      <ScheduleSongSlideList
        item={item}
        presentedInfo={presentedInfo}
        itemStartFlatIndex={itemStartFlatIndex}
        highlightedRef={highlightedRef}
        onSlideClick={onSlideClick}
      />
    )
  }

  if (item.itemType === 'bible_passage') {
    return (
      <ScheduleBiblePassageVerseList
        item={item}
        presentedInfo={presentedInfo}
        itemStartFlatIndex={itemStartFlatIndex}
        highlightedRef={highlightedRef}
        onVerseClick={onVerseClick}
      />
    )
  }

  if (
    (item.itemType === 'slide' && item.slideType === 'versete_tineri') ||
    item.itemType === 'verses'
  ) {
    return (
      <ScheduleVerseteTineriEntryList
        item={item}
        presentedInfo={presentedInfo}
        itemStartFlatIndex={itemStartFlatIndex}
        highlightedRef={highlightedRef}
        onEntryClick={onEntryClick}
      />
    )
  }

  if (item.itemType === 'slide' && item.slideType === 'scene') {
    return (
      <ScheduleSceneSlideRow
        item={item}
        presentedInfo={presentedInfo}
        itemStartFlatIndex={itemStartFlatIndex}
        highlightedRef={highlightedRef}
        onSceneClick={onSceneClick}
      />
    )
  }

  if (isBlankScreen(item)) {
    return (
      <BlankScreenRow
        item={item}
        presentedInfo={presentedInfo}
        itemStartFlatIndex={itemStartFlatIndex}
        highlightedRef={highlightedRef}
        onClick={onSingleStepClick}
      />
    )
  }

  if (item.itemType === 'slide' && item.slideType === 'announcement') {
    return (
      <ScheduleAnnouncementSlideRow
        item={item}
        presentedInfo={presentedInfo}
        itemStartFlatIndex={itemStartFlatIndex}
        highlightedRef={highlightedRef}
        onAnnouncementClick={onAnnouncementClick}
      />
    )
  }

  if (item.itemType === 'video' && !isBackgroundVideo(item)) {
    return (
      <VideoStepRow
        item={item}
        presentedInfo={presentedInfo}
        itemStartFlatIndex={itemStartFlatIndex}
        highlightedRef={highlightedRef}
        onSingleStepClick={onSingleStepClick}
      />
    )
  }

  if (item.itemType === 'countdown') {
    return countScheduleItemSteps(item) ? (
      <CountdownStepRow
        item={item}
        presentedInfo={presentedInfo}
        itemStartFlatIndex={itemStartFlatIndex}
        highlightedRef={highlightedRef}
        onClick={onSingleStepClick}
      />
    ) : null
  }

  if (item.itemType === 'slides') {
    return (
      <DeckSlideRows
        deck={item.itemConfig as SlideDeck}
        itemStartFlatIndex={itemStartFlatIndex}
        presentedFlatIndex={
          presentedInfo?.type === 'deck_slide'
            ? presentedInfo.scheduleItemIndex
            : null
        }
        highlightedRef={highlightedRef}
        onStepClick={(stepIndex) => onDeckStepClick?.(item, stepIndex)}
        onEdit={(slide) => openDeckEditor(item.scheduleId, item.id, slide)}
      />
    )
  }

  if (item.itemType === 'music') return <MusicPlayRow item={item} />

  if (item.itemType === 'schedule') {
    return (
      <NestedScheduleItems
        item={item}
        presentedInfo={presentedInfo}
        itemStartFlatIndex={itemStartFlatIndex}
        highlightedRef={highlightedRef}
        onSlideClick={onSlideClick}
        onVerseClick={onVerseClick}
        onEntryClick={onEntryClick}
        onAnnouncementClick={onAnnouncementClick}
        onSceneClick={onSceneClick}
        onSingleStepClick={onSingleStepClick}
        onDeckStepClick={onDeckStepClick}
      />
    )
  }

  return null
}
