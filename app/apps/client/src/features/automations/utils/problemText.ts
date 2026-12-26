import { bold } from './bold'
import { joinNames } from './joinNames'
import type { SentenceContext } from './sentenceContext'
import { settingLabels } from './settingLabels'
import type { AutomationProblem } from '../types'

/** What is wrong with an automation, and what follows from it. */
export function problemText(
  problem: AutomationProblem,
  context: SentenceContext,
): string {
  const { language, sceneName, t } = context
  const say = (key: string, words?: Record<string, unknown>) =>
    t(`automations:problems.${key}`, words)
  switch (problem.kind) {
    case 'clash':
      return say('clash', { settings: settingLabels(problem.values, context) })
    case 'lostScene':
      return say('lostScene', { scene: bold(problem.scene) })
    case 'otherScenes':
      return say('otherScenes', {
        count: problem.scenes.length,
        scenes: joinNames(
          problem.scenes.map((scene) => bold(sceneName(scene))),
          language,
        ),
      })
    default:
      return say(problem.kind)
  }
}
