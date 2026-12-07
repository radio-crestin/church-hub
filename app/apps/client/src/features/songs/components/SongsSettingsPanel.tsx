import { SONGS_SETTINGS_GROUPS } from './settings-groups/songsSettingsGroups'

/**
 * Settings › Songs, in four groups a volunteer reads at a glance: the
 * church's own songs, getting songs from others (the church PC's job),
 * sharing them, and search. Keyboard shortcuts live in /settings/shortcuts.
 */
export function SongsSettingsPanel() {
  return (
    <div className="space-y-10">
      {SONGS_SETTINGS_GROUPS.map(({ id, Component }) => (
        <Component key={id} />
      ))}
    </div>
  )
}
