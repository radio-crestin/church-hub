import { weekdayInSentence } from '~/utils/weekdayInSentence'
import { bold } from './bold'
import { joinNames } from './joinNames'
import { mixerSentence } from './mixerSentence'
import type { SentenceContext } from './sentenceContext'
import type { AutomationWhat } from '../types'

const DAYS_IN_A_WEEK = 7
/** The week as people count it: from Monday, Sunday last. */
const fromMonday = (day: number) => (day + 6) % DAYS_IN_A_WEEK

/** What an automation does, in one plain sentence. */
export function automationSentence(
  what: AutomationWhat,
  context: SentenceContext,
): string {
  const { language, sceneName, t } = context
  const say = (key: string, words?: Record<string, unknown>) =>
    t(`automations:say.${key}`, words)

  switch (what.kind) {
    case 'mixer':
      return mixerSentence(
        what.automation,
        what.songs.map(({ title }) => title),
        context,
      )
    case 'contentScene':
      return say('contentScene', {
        content: bold(say(`content.${what.content}`)),
        scene: bold(sceneName(what.scene)),
      })
    case 'streamStartScene':
    case 'streamStopScene':
      return say(what.kind, { scene: bold(sceneName(what.scene)) })
    case 'presentationStart':
    case 'presentationStop':
      return say(what.kind, {
        event: say(`event.${what.trigger.event}`, {
          scene: bold(sceneName(what.trigger.sceneName ?? '')),
        }),
        title: bold(what.title),
      })
    case 'presentationAppStart':
      return say(what.kind, { title: bold(what.title) })
    case 'presentationDays': {
      const { days, from } = what.startOn
      const words = { time: bold(from), title: bold(what.title) }
      if (days.length === DAYS_IN_A_WEEK) return say('presentationDaily', words)
      const names = [...days]
        .sort((a, b) => fromMonday(a) - fromMonday(b))
        .map((day) => bold(weekdayInSentence(day, language)))
      return say(what.kind, { ...words, days: joinNames(names, language) })
    }
    case 'presentationAutoplay':
      return say(what.loop ? 'presentationAutoplayLoop' : what.kind, {
        title: bold(what.title),
        count: what.seconds,
        seconds: bold(String(what.seconds)),
      })
    case 'screenOpen':
    case 'webhook':
      return say(what.kind, { name: bold(what.name) })
    case 'youtubeText': {
      if (!what.songs) return say('youtubeVerses')
      return say(what.verses ? 'youtubeSongsAndVerses' : 'youtubeSongs')
    }
    case 'musicFade':
      return say(what.kind, { count: what.seconds })
    case 'driveBackup':
    case 'cloudBackup':
      return say(what.kind, { count: what.everyHours })
    default:
      return say(what.kind)
  }
}
