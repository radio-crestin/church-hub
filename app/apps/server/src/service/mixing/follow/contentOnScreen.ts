import type { ContentKind, ServiceMoment } from './types'
import { detectContentType } from '../../livestream/obs/content-type-detector'
import type { LiveContentType } from '../../livestream/obs/content-types'
import type { PresentationState } from '../../presentation/types'

const KIND_OF: Partial<Record<LiveContentType, ContentKind>> = {
  song_temporary: 'song',
  song_schedule: 'song',
  bible: 'bible',
  bible_passage: 'bible',
  announcement: 'announcement',
  versete_tineri: 'versete_tineri',
}

/** What the screens show, as the mix layers see it: the content kind and the song, if one is on screen. */
export function contentOnScreen(
  state: PresentationState,
): Pick<ServiceMoment, 'content' | 'songId'> {
  const content = KIND_OF[detectContentType(state)] ?? null
  const shown = state.temporaryContent
  const songId =
    content === 'song' && shown?.type === 'song' ? shown.data.songId : null
  return { content, songId }
}
