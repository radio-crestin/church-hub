import { bold } from './bold'
import { joinActions } from './joinActions'
import { joinNames } from './joinNames'
import { mixerActions } from './mixerActions'
import type { SentenceContext } from './sentenceContext'
import type { MixerDraft } from '../types'

/** A mixer automation in one plain sentence: "When the scene Sermon comes on, mute Choir and Keys." */
export function mixerSentence(
  { trigger, values, atEnd }: MixerDraft,
  /** Its songs' titles; null for a deleted one. */
  songs: (string | null)[],
  context: SentenceContext,
): string {
  const { language, sceneName, t } = context
  const actions = joinActions(mixerActions(values, context), t)
  if (trigger.kind === 'always') return t('automations:say.always', { actions })

  const stays = (key: string) =>
    atEnd === 'leave' ? ` ${t(`automations:say.${key}`)}` : ''
  const oneOf = (names: string[]) => joinNames(names, language, 'disjunction')

  if (trigger.kind === 'scene') {
    const scenes = oneOf(trigger.scenes.map((scene) => bold(sceneName(scene))))
    return t('automations:say.whenScene', { scenes, actions }) + stays('stays')
  }
  const titles = oneOf(
    songs.map((title) => bold(title ?? t('automations:say.deletedSong'))),
  )
  return (
    t('automations:say.whenSong', { songs: titles, actions }) +
    stays('staysSong')
  )
}
