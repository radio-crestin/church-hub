import { SettingsSection } from '~/features/settings/components/SettingsSection'
import { DiscoverySyncSettings } from '~/features/song-discovery'
import { SongLibraries } from '~/features/song-discovery/components/SongLibraries'
import { PermissionGate } from '~/ui/PermissionGate'
import { LinkSourcesSection } from './LinkSourcesSection'

/**
 * Where new songs come from, on the church PC: Church Hub's libraries and
 * those other churches list, links someone sent, and how their songs are kept
 * up to date.
 */
export function ReceiveSongsSettings() {
  return (
    <>
      <PermissionGate permission="songs.create">
        <SongLibraries defaultOpen />
        <PermissionGate permission="songs.edit">
          <SettingsSection>
            <LinkSourcesSection />
          </SettingsSection>
        </PermissionGate>
      </PermissionGate>
      <SettingsSection testId="song-updates-settings">
        <DiscoverySyncSettings />
      </SettingsSection>
    </>
  )
}
