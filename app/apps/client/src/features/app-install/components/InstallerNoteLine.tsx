import type { InstallerText } from '../../../../../landing/src/release/describeInstaller'
import { installerHref } from '../../../../../landing/src/release/installerHref'
import type { NativeInstaller } from '../service/findNativeInstaller'

interface InstallerNoteLineProps {
  installer: NativeInstaller
  text: InstallerText
}

/**
 * The landing page's note under its download button, when the browser can't
 * be sure (an Intel Mac, with its installer; Windows or Linux on ARM) or no
 * tested version has an installer for Linux.
 */
export function InstallerNoteLine({ installer, text }: InstallerNoteLineProps) {
  const { note, intel } = installer
  if (!note) return null
  return (
    <p className="mt-2 text-xs text-fg-hint" data-testid="install-native-note">
      {text.cta.notes[note]}
      {note === 'macIntel' && intel && (
        <>
          {' '}
          <a
            href={installerHref('macos-x64', intel)}
            className="rounded text-fg-label underline underline-offset-2 hover:text-fg focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-focus"
          >
            {text.cta.notes.macIntelLink}
          </a>
        </>
      )}
    </p>
  )
}
