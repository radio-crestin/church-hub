import { renderStep } from './renderStep'
import { yamlScalar } from './yamlScalar'
import type { Playbook } from '../types'

/** A playbook as markdown, the way parsePlaybook reads it. */
export function renderPlaybook(playbook: Playbook): string {
  const frontmatter = [
    '---',
    `name: ${playbook.name}`,
    `title: ${yamlScalar(playbook.title)}`,
    `description: ${yamlScalar(playbook.description)}`,
    ...(playbook.equipment.length
      ? [
          'equipment:',
          ...playbook.equipment.map((item) => `  - ${yamlScalar(item)}`),
        ]
      : []),
    ...(playbook.estimatedTime
      ? [`estimated-time: ${yamlScalar(playbook.estimatedTime)}`]
      : []),
    ...(playbook.cadence ? [`cadence: ${playbook.cadence}`] : []),
    '---',
  ].join('\n')
  const sections = [
    frontmatter,
    playbook.intro,
    ['## Steps', ...playbook.steps.map(renderStep)].join('\n\n'),
    playbook.outro,
  ].filter(Boolean)
  return `${sections.join('\n\n')}\n`
}
