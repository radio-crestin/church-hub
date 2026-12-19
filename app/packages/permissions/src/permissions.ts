/**
 * Every permission the app has, in the order Settings › Users lists them.
 * The server checks them (requirePermission), the client asks for them
 * (usePermissions), and an admin has them all.
 */
export const ALL_PERMISSIONS = [
  // Songs
  'songs.view',
  'songs.create',
  'songs.edit',
  'songs.delete',
  'songs.add_to_queue',
  'songs.present_now',
  // Song versions: linked variants of the same hymn and suggested matches,
  // each granted on its own, so seeing a song doesn't show its variants.
  'song_versions.view',
  'song_versions.create',
  'song_versions.edit',
  'song_versions.delete',
  // Bible
  'bible.view',
  'bible.import',
  'bible.delete',
  'bible.add_to_queue',
  'bible.present_now',
  // Control room; propose: a song, a slide or a passage to who presents.
  'control_room.view',
  'control_room.control',
  'control_room.propose',
  // Programs (presentations); propose: a change for a lead to approve;
  // approve: answer the proposed changes.
  'programs.view',
  'programs.create',
  'programs.edit',
  'programs.delete',
  'programs.import_to_queue',
  'programs.propose',
  'programs.approve',
  // Queue
  'queue.view',
  'queue.add',
  'queue.remove',
  'queue.reorder',
  'queue.clear',
  // Settings
  'settings.view',
  'settings.edit',
  'settings.edit_appearance',
  // Displays
  'displays.view',
  'displays.create',
  'displays.edit',
  'displays.delete',
  // Users
  'users.view',
  'users.create',
  'users.edit',
  'users.delete',
  // Song key
  'song_key.view',
  'song_key.edit',
  // Application logs: view the local log files, clear them
  'logs.view',
  'logs.clear',
  // Messages: the chat between the worship team and the control room
  'chat.use',
  'chat.manage',
  // Mixing (the sound console): read it, change its sound, choose which one
  'mixing.view',
  'mixing.control',
  'mixing.setup',
  // Terminals in Mixing: watch one read-only, or start agents and type
  'mixing.terminals_watch',
  'mixing.terminals_run',
  // Pages with one permission each: opening the page and using its controls
  'music.use',
  'livestream.use',
  'live_translation.use',
] as const

/** A permission built into the app (custom pages add their own, client-side). */
export type BuiltInPermission = (typeof ALL_PERMISSIONS)[number]
