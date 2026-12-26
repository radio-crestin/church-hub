import type { TFunction } from 'i18next'

import type { ContentType } from '../../types'
import type { ContentData } from '../rendering/types'

/** What the editor draws on each slide type while its layout is edited. */
export function sampleContent(t: TFunction): Record<
  ContentType,
  {
    main?: string
    reference?: string
    person?: string
    songKey?: string
    amen?: string
    songTitle?: string
    songTitleNumber?: string
  }
> {
  // Every slide of a song shows its title
  const title = {
    songTitle: t('slideSamples.title'),
    songTitleNumber: 'PDC 19',
  }
  return {
    song: {
      main: t('slideSamples.song'),
      songKey: 'G',
      amen: 'Amin!',
      ...title,
    },
    song_first_slide: {
      main: t('slideSamples.song'),
      songKey: 'G',
      ...title,
    },
    song_last_slide: {
      main: t('slideSamples.song'),
      amen: 'Amin!',
      ...title,
    },
    bible: {
      reference: t('slideSamples.verseRef'),
      main: t('slideSamples.verse'),
    },
    bible_passage: {
      reference: t('slideSamples.passageRef'),
      main: t('slideSamples.passage'),
    },
    announcement: {
      main: t('slideSamples.announcement'),
    },
    versete_tineri: {
      person: 'Andrei Popescu',
      reference: t('slideSamples.readingRef'),
      main: t('slideSamples.reading'),
    },
    empty: {},
    screen_share: {},
    // A deck slide brings its own design: there is no layout to edit.
    deck_slide: {},
  }
}

/** A slide type's sample, as the renderer takes it. */
export function sampleContentData(
  contentType: ContentType,
  samples: ReturnType<typeof sampleContent>,
): ContentData {
  const sample = samples[contentType]
  switch (contentType) {
    case 'song':
    case 'song_first_slide':
    case 'song_last_slide':
      return {
        mainText: sample.main,
        songKey: sample.songKey,
        amen: sample.amen,
        songTitle: sample.songTitle,
        songTitleNumber: sample.songTitleNumber,
      }
    case 'bible':
    case 'bible_passage':
    case 'versete_tineri':
      return {
        contentText: sample.main,
        referenceText: sample.reference,
        personLabel: sample.person,
      }
    case 'announcement':
      return { mainText: sample.main }
    default:
      return {}
  }
}
