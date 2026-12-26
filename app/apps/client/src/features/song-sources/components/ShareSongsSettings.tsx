import { hasPcTools } from '~/features/app-runtime'
import { SettingsSection } from '~/features/settings/components/SettingsSection'
import { PermissionGate } from '~/ui/PermissionGate'
import { OwnStorageSharing } from './OwnStorageSharing'
import { ShareMySongsSection } from './ShareMySongsSection'
import { SongFileExportSection } from './SongFileExportSection'
import { SubmitToLibrarySection } from './SubmitToLibrarySection'

/**
 * Every way a church gives its songs away, simplest first: a link for other
 * churches, the Church Hub Library, a file, then its own S3 bucket (folded).
 * Without the church PC's app, what needs no PC stays: the Library and the file.
 */
export function ShareSongsSettings() {
  return (
    <>
      {hasPcTools() && (
        <PermissionGate permission="settings.edit">
          <SettingsSection>
            <ShareMySongsSection />
          </SettingsSection>
        </PermissionGate>
      )}
      <PermissionGate permission="songs.edit">
        <SettingsSection>
          <SubmitToLibrarySection />
        </SettingsSection>
      </PermissionGate>
      <SettingsSection>
        <SongFileExportSection />
      </SettingsSection>
      {hasPcTools() && (
        <PermissionGate permission="settings.edit">
          <SettingsSection testId="own-storage-sharing">
            <OwnStorageSharing />
          </SettingsSection>
        </PermissionGate>
      )}
    </>
  )
}
