import { SUNDAY_SKILL } from './sundaySkill'
import type { PlaybookSkill } from './types'
import { splitFrontmatter } from '../format/splitFrontmatter'
import { getPlaybook } from '../getPlaybook'
import { listPlaybooks } from '../listPlaybooks'
import { RUN_RULES } from '../runRules'

/**
 * Every playbook that can be followed, as a skill a session's agent loads
 * by itself when the user asks for its job ("let's get ready for Sunday",
 * "check the lines"), plus the Sunday skill that picks the playbook to go
 * on with. Read when a session starts: a playbook edited later reaches the
 * agent through get_playbook.
 */
export function playbookSkills(): PlaybookSkill[] {
  const playbooks = listPlaybooks()
    .filter((summary) => summary.errors.length === 0)
    .map((summary) => {
      const { markdown, title, description } = getPlaybook(summary.id)
      return {
        name: summary.id,
        description: `${description} Church Hub's "${title}" playbook: run it step by step with the user.`,
        body: [
          `# ${title}`,
          `Church Hub's playbook \`${summary.id}\`. Run it with the user, step by step. If it may have changed since this session started, read it again with get_playbook.`,
          RUN_RULES,
          splitFrontmatter(markdown).body.trim(),
        ].join('\n\n'),
      }
    })
  return [SUNDAY_SKILL, ...playbooks]
}
