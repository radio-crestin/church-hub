import type { ScheduleStep } from './buildScheduleSteps'
import { nextItemPreview } from './nextItemPreview'
import { parseReference, stepEntries, stepVerses } from './stepContent'
import { createLogger } from '../../utils/logger'
import { broadcastOBSCurrentScene } from '../../websocket'
import { presentCountdownSlide } from '../countdown/presentCountdownSlide'
import type { CountdownConfig } from '../countdown/types'
import { switchScene } from '../livestream/obs/scenes'
import {
  presentTemporaryAnnouncement,
  presentTemporaryBiblePassage,
  presentTemporaryScene,
  presentTemporarySong,
  presentTemporaryVerseteTineri,
} from '../presentation/presentation-state'
import { presentTemporaryDeckSlide } from '../presentation/presentTemporaryDeckSlide'
import { presentTemporaryVideo } from '../presentation/presentTemporaryVideo'
import type { PresentationState } from '../presentation/types'
import type { VideoItemConfig } from '../schedule-items'
import type { ScheduleItem } from '../schedules/types'
import { deckSteps } from '../slides-deck/deckSteps'
import type { SlideDeck } from '../slides-deck/types'
import { showWebPageItem, type WebPageConfig } from '../web-pages'

const logger = createLogger('schedule-automation')

/**
 * Puts one step of a presentation on the projector, carrying the presentation
 * and the step's position as every page does (`scheduleId` +
 * `scheduleItemIndex`), so the rows light up the same as a manual run.
 */
export async function presentScheduleStep(
  scheduleId: number,
  items: ScheduleItem[],
  step: ScheduleStep,
  stepIndex: number,
): Promise<PresentationState> {
  const { item, index } = step
  const common = {
    nextItemPreview: nextItemPreview(items, item),
    scheduleId,
    scheduleItemIndex: stepIndex,
  }

  switch (step.type) {
    case 'slide':
      return presentTemporarySong({
        songId: item.songId as number,
        slideIndex: index,
        ...common,
      })
    case 'verse': {
      const verses = item.biblePassageVerses
      const first = parseReference(verses[0]?.reference ?? '')
      const last = parseReference(verses.at(-1)?.reference ?? '')
      return presentTemporaryBiblePassage({
        translationId: 0,
        translationAbbreviation: item.biblePassageTranslation || '',
        bookCode: '',
        bookName: first.bookName,
        startChapter: first.chapter,
        startVerse: first.verse,
        endChapter: last.chapter,
        endVerse: last.verse,
        verses: stepVerses(item),
        currentVerseIndex: index,
        ...common,
      })
    }
    case 'entry':
      return presentTemporaryVerseteTineri({
        entries: stepEntries(item),
        currentEntryIndex: index,
        ...common,
      })
    case 'scene': {
      const sceneName = item.obsSceneName ?? ''
      try {
        await switchScene(sceneName)
        broadcastOBSCurrentScene(sceneName)
      } catch (error) {
        // OBS may not be connected; the empty slide still goes up.
        logger.warning(`Failed to switch OBS scene "${sceneName}": ${error}`)
      }
      return presentTemporaryScene({ obsSceneName: sceneName, ...common })
    }
    // No scene to switch to: only the empty slide (isBlankScreen).
    case 'blank':
      return presentTemporaryScene({ obsSceneName: '', ...common })
    case 'video':
      return presentTemporaryVideo({
        mediaId: item.video?.mediaId ?? '',
        url: item.video?.url ?? '',
        loop: (item.itemConfig as VideoItemConfig | null)?.loop === true,
        ...common,
      })
    case 'countdown':
      return presentCountdownSlide({
        config: item.itemConfig as CountdownConfig,
        itemId: item.id,
        ...common,
      })
    case 'web_page':
      return showWebPageItem(item.id, item.itemConfig as WebPageConfig, {
        scheduleId,
        scheduleItemIndex: stepIndex,
      })
    case 'deck': {
      const deck = item.itemConfig as SlideDeck
      const at = deckSteps(deck)[index]
      const slide = at && deck.slides[at.slideIndex]
      if (!at || !slide) {
        throw new Error(`Deck item ${item.id} has no step ${index}`)
      }
      return presentTemporaryDeckSlide({
        itemId: item.id,
        width: deck.width,
        height: deck.height,
        slide,
        slideIndex: at.slideIndex,
        slideCount: deck.slides.length,
        buildIndex: at.buildIndex,
        ...common,
      })
    }
    case 'announcement':
      return presentTemporaryAnnouncement({
        content: item.slideContent ?? '',
        ...common,
      })
  }
}
