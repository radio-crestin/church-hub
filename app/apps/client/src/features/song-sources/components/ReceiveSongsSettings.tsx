import { SettingsSection } from '~/features/settings/components/SettingsSection'
import { DiscoverySyncSettings } from '~/features/song-discovery'
import { LibraryCatalog } from '~/features/song-discovery/components/LibraryCatalog'
import { useSongSources } from '~/features/song-discovery/hooks/useSongSources'
import { PermissionGate } from '~/ui/PermissionGate'
import { LinkSourcesSection } from './LinkSourcesSection'

/**
 * Where new songs come from, on the church PC: the libraries other churches
 * list, links someone sent, and how their songs are kept up to date.
 */
export function ReceiveSongsSettings() {
  const { data: sources = [] } = useSongSources()

  return (
    <>
      <PermissionGate permission="songs.create">
        <LibraryCatalog sources={sources} defaultOpen />
        <SettingsSection>
          <LinkSourcesSection />
        </SettingsSection>
      </PermissionGate>
      <SettingsSection testId="song-updates-settings">
        <DiscoverySyncSettings />
      </SettingsSection>
    </>
  )
}
