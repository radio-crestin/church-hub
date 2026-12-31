import {
  describePassage,
  describeVerse,
  describeVerseteEntry,
} from './describeBible'
import { describeSong } from './describeSong'
import type { LiveContent, LiveMedia } from './types'
import { toPlainText } from '../../utils/toPlainText'
import { isBlankScreen } from '../presentation/isBlankScreen'
import type { PresentationState, TemporaryContent } from '../presentation/types'

const NOTHING: LiveContent = {
  type: null,
  kind: null,
  key: null,
  position: null,
  visible: false,
  text: '',
  song: null,
  bible: null,
  announcement: null,
  media: null,
}

function media(type: LiveMedia['type'], fields: Partial<LiveMedia>): LiveMedia {
  return {
    type,
    url: null,
    sceneName: null,
    slideIndex: null,
    slideCount: null,
    ...fields,
  }
}

/** The content, whether or not the screens show it now. */
function describe(content: TemporaryContent): Omit<LiveContent, 'visible'> {
  const base = { ...NOTHING, type: content.type }
  switch (content.type) {
    case 'song': {
      const song = describeSong(content.data)
      return {
        ...base,
        kind: 'song',
        key: `song:${song.id}`,
        position: song.slideIndex,
        text: song.slideText,
        song,
      }
    }
    case 'bible': {
      const { translationId, bookId, chapter, currentVerseIndex } = content.data
      const bible = describeVerse(content.data)
      return {
        ...base,
        kind: 'bible',
        key: `bible:${translationId}:${bookId}:${chapter}`,
        position: currentVerseIndex,
        text: bible.verses[0]?.text ?? '',
        bible,
      }
    }
    case 'bible_passage': {
      const bible = describePassage(content.data)
      return {
        ...base,
        kind: 'bible',
        key: `passage:${content.data.translationId}:${bible.reference}`,
        position: content.data.currentVerseIndex,
        text: bible.verses[0]?.text ?? '',
        bible,
      }
    }
    case 'versete_tineri': {
      const { entries, currentEntryIndex, slideshow } = content.data
      const entry = entries[currentEntryIndex]
      return {
        ...base,
        kind: 'bible',
        key: `versete:${slideshow ?? entries.map((e) => e.id).join(',')}`,
        position: currentEntryIndex,
        text: entry ? toPlainText(entry.text) : '',
        bible: entry ? describeVerseteEntry(entry) : null,
      }
    }
    case 'announcement': {
      const text = toPlainText(content.data.content)
      return {
        ...base,
        kind: 'announcement',
        key: `announcement:${Bun.hash(content.data.content).toString(36)}`,
        text,
        announcement: { text },
      }
    }
    case 'scene':
      return {
        ...base,
        kind: 'media',
        key: `scene:${content.data.obsSceneName}`,
        media: media('scene', { sceneName: content.data.obsSceneName }),
      }
    case 'screen_share':
      return {
        ...base,
        kind: 'media',
        key: `screen_share:${content.data.startedAt}`,
        media: media('screen_share', {}),
      }
    case 'web_page':
      return {
        ...base,
        kind: 'media',
        key: `web_page:${content.data.pageId}`,
        media: media('web_page', {}),
      }
    case 'video':
    case 'image':
      return {
        ...base,
        kind: 'media',
        key: `${content.type}:${content.data.mediaId}`,
        media: media(content.type, { url: content.data.url }),
      }
    case 'deck_slide':
      return {
        ...base,
        kind: 'media',
        key: `deck:${content.data.itemId}`,
        position: content.data.slideIndex,
        media: media('deck_slide', {
          slideIndex: content.data.slideIndex,
          slideCount: content.data.slideCount,
        }),
      }
  }
}

/** What the presentation holds and whether the screens show it now. */
export function toLiveContent(state: PresentationState): LiveContent {
  const content = state.temporaryContent
  if (!content || isBlankScreen(content)) return NOTHING
  return {
    ...describe(content),
    visible: state.isPresenting && !state.isHidden,
  }
}
