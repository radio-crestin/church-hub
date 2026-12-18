import type { PlaybookSkill } from './types'
import { SUNDAY_PLAYBOOK_IDS } from '../sundayPlaybooks'

/** The skill for "get ready for Sunday": where the Sunday stands, and the playbook to go on with. */
export const SUNDAY_SKILL: PlaybookSkill = {
  name: 'sunday',
  description:
    "Get the church's sound ready for Sunday, or go on from where it stands: set up the room, prepare the week, power up and check lines, soundcheck and mix, run the service, save and shut down. Use when the user wants to get ready, asks what is left, or says it is Sunday.",
  body: `# Sunday

Guide the user through the Sunday, from an empty room to a service mixed and put away, with Church Hub's Sunday playbooks, in this order: ${SUNDAY_PLAYBOOK_IDS.join(', ')}.

1. Read playbook_status with no playbookId: each Sunday playbook with its steps as they stand (verified by Church Hub, done or skipped today, recheck, todo) and every check.
2. Tell the user in two or three lines where the Sunday stands: what is done, what needs a look again, and the playbook to go on with (the first one with steps still to do; room-setup only when the room or console is new, or one of its checks fails).
3. Ask with ask_user which playbook to run now, the one you'd go on with first and marked "(Recommended)".
4. Run it with its own skill (the playbook's id), then come back here for the next one.`,
}
