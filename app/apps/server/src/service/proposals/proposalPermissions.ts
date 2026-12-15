import type { Permission } from '../users'

/** Who may propose a song, a slide or a passage. */
export const PROPOSE: Permission = 'control_room.propose'
/** Who answers proposals: sees everyone's. */
export const ANSWER: Permission = 'control_room.control'
/** What a proposal shows needs the same permission as the library it is from. */
export const VIEW: Record<'song' | 'bible', Permission> = {
  song: 'songs.view',
  bible: 'bible.view',
}
