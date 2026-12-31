import { Download, Monitor } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { ChoiceSection } from './ChoiceSection'
import { InstallerNoteLine } from './InstallerNoteLine'
import {
  installerLabel,
  installerMeta,
} from '../../../../../landing/src/release/describeInstaller'
import { installerHref } from '../../../../../landing/src/release/installerHref'
import { useNativeInstaller } from '../hooks/useNativeInstaller'
import { installerTexts } from '../utils/installerTexts'
import { landingDownloadsHref } from '../utils/landingDownloadsHref'

/**
 * The desktop app, recommended: the landing page's download for this
 * computer ("Download for macOS (Apple Silicon)", version and size), else
 * its list of every system, which "Other systems" opens too.
 */
export function NativeAppChoice() {
  const { t, i18n } = useTranslation('sidebar')
  const language = i18n.language
  const text = installerTexts(language)
  const installer = useNativeInstaller()
  const download = installer?.download
  const allSystems = landingDownloadsHref(language)

  return (
    <ChoiceSection
      testId="install-choice-native"
      icon={Monitor}
      title={t('installApp.native.title')}
      body={t('installApp.native.body')}
      aside={
        <span
          className="shrink-0 rounded-md bg-field px-1.5 py-0.5 text-xs font-medium text-fg-label"
          data-testid="install-recommended"
        >
          {t('installApp.recommended')}
        </span>
      }
    >
      <a
        href={
          download
            ? installerHref(download.platform, download.installer)
            : allSystems
        }
        className="flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2 text-center text-sm font-medium text-white hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus md:min-h-9 md:py-1.5"
        data-testid="install-native-download"
      >
        <Download
          size={16}
          strokeWidth={1.5}
          className="shrink-0"
          aria-hidden
        />
        {download ? installerLabel(text, download.platform) : text.cta.download}
      </a>
      <div className="mt-2 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 text-xs text-fg-hint">
        <span className="tabular-nums" data-testid="install-native-meta">
          {download
            ? installerMeta(
                text,
                download.platform,
                download.installer,
                language,
              )
            : installer?.note !== 'linuxNone' && text.cta.metaDefault}
        </span>
        <a
          href={allSystems}
          className="rounded text-fg-label underline underline-offset-2 hover:text-fg focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-focus"
          data-testid="install-native-other-systems"
        >
          {text.cta.moreSystems}
        </a>
      </div>
      {installer && <InstallerNoteLine installer={installer} text={text} />}
    </ChoiceSection>
  )
}
