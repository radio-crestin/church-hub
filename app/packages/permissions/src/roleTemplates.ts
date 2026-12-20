import {
  PUBLIC_ACCOUNT,
  WORSHIP_TEAM_ACCOUNT,
  WORSHIP_TEAM_LEAD_ACCOUNT,
} from './defaultAccounts'
import { ADMINISTRATOR_PERMISSIONS } from './administratorPermissions'
import type { BuiltInPermission } from './permissions'

/**
 * The roles every install has in its roles table (the server's
 * db/migrations/seed), each with its template's permissions.
 */
export const SYSTEM_ROLES = [
  'admin',
  'presenter',
  'viewer',
  'queue_manager',
] as const

export type RoleTemplate =
  | (typeof SYSTEM_ROLES)[number]
  | 'song_key_only'
  | (typeof PUBLIC_ACCOUNT)['key']
  | (typeof WORSHIP_TEAM_ACCOUNT)['key']
  | (typeof WORSHIP_TEAM_LEAD_ACCOUNT)['key']

/**
 * The permission sets Settings › Users offers when adding or editing an
 * account: the system roles', and the default accounts' exactly.
 */
export const ROLE_TEMPLATES: Record<
  RoleTemplate,
  readonly BuiltInPermission[]
> = {
  admin: ADMINISTRATOR_PERMISSIONS,
  presenter: [
    'control_room.view',
    'control_room.control',
    'songs.view',
    'song_versions.view',
    'songs.add_to_queue',
    'songs.present_now',
    'bible.view',
    'bible.add_to_queue',
    'bible.present_now',
    'queue.view',
    'queue.add',
    'queue.remove',
    'queue.reorder',
    'programs.view',
    'programs.import_to_queue',
    'displays.view',
    'chat.use',
    'music.use',
    'livestream.use',
  ],
  viewer: [
    'control_room.view',
    'songs.view',
    'song_versions.view',
    'bible.view',
    'programs.view',
    'queue.view',
    'displays.view',
  ],
  queue_manager: [
    'queue.view',
    'queue.add',
    'queue.remove',
    'queue.reorder',
    'queue.clear',
    'songs.view',
    'song_versions.view',
    'songs.add_to_queue',
    'bible.view',
    'bible.add_to_queue',
    'programs.view',
    'programs.import_to_queue',
    'control_room.view',
  ],
  song_key_only: ['song_key.view', 'song_key.edit'],
  public: PUBLIC_ACCOUNT.permissions,
  worship_team: WORSHIP_TEAM_ACCOUNT.permissions,
  worship_team_lead: WORSHIP_TEAM_LEAD_ACCOUNT.permissions,
}
