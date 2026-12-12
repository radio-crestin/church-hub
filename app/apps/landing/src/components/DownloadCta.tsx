import { ChevronDown, Download, ExternalLink } from 'lucide-react'
import { type ReactNode, useId } from 'react'

import { usePage } from './PageContext'
import { installerVersion } from '../release/describeInstaller'
import { installerHref } from '../release/installerHref'
import { PLATFORMS, type Platform } from '../release/pickDownloads'
import { RELEASES_URL } from '../site'

interface DownloadCtaProps {
  /** `inverse`: white on the blue download slab. */
  tone?: 'default' | 'inverse'
  /** A second action beside the download (the hero's web app); under it on phones. */
  children?: ReactNode
}

/** One installer of the menu: its system, version and size; the visitor's marked. */
function DownloadMenuItem({ platform }: { platform: Platform }) {
  const { locale, strings, downloads } = usePage()
  const { download, systems } = strings
  const installer = downloads.byPlatform[platform]
  return (
    <a
      role="menuitem"
      tabIndex={-1}
      href={installerHref(installer)}
      className="download-menu-item"
      data-cta-menu-item={platform}
      // A system the build's release lacks appears once GitHub has it.
      hidden={!installer}
    >
      <span className="download-menu-name">
        {systems[platform].label}
        <span className="your-system">{download.yourSystem}</span>
      </span>
      <span className="download-menu-meta">
        <span data-cta-menu-version>
          {installer && installerVersion(installer, locale)}
        </span>
        <span data-cta-menu-test hidden={!installer?.prerelease}>
          {` · ${download.testVersion}`}
        </span>
      </span>
    </a>
  )
}

/** Every installer of the release, and every release on GitHub. */
function DownloadMenu({ id }: { id: string }) {
  const { cta } = usePage().strings
  return (
    <div
      id={id}
      role="menu"
      aria-label={cta.menuLabel}
      className="download-menu"
      data-cta-menu
      hidden
    >
      {PLATFORMS.map((platform) => (
        <DownloadMenuItem key={platform} platform={platform} />
      ))}
      <div role="separator" className="download-menu-separator" />
      <a
        role="menuitem"
        tabIndex={-1}
        href={RELEASES_URL}
        className="download-menu-item download-menu-releases"
        data-cta-menu-releases
      >
        {cta.allReleases}
        <ExternalLink size={14} strokeWidth={2} aria-hidden="true" />
      </a>
    </div>
  )
}

/**
 * The page's primary action: a split button. Its main part is built pointing
 * at the download list; src/client/downloads.ts points it at the visitor's
 * installer, says which one ("Download for macOS (Apple Silicon)", version,
 * size) and adds a note when the browser cannot be sure (an Intel Mac,
 * Windows on ARM, a phone). Its caret opens the menu of every installer
 * (src/client/downloadMenu.ts).
 */
export function DownloadCta({ tone = 'default', children }: DownloadCtaProps) {
  const { cta } = usePage().strings
  const menuId = useId()
  const inverse = tone === 'inverse'
  const button = `${inverse ? 'button-inverse' : 'button-primary'} button-xl focus-ring`
  return (
    <div className={`cta @container ${inverse ? 'cta-inverse' : ''}`} data-cta>
      <div className="cta-actions">
        <div className="download-split" data-cta-split>
          <a href="#download" className={button} data-cta-link>
            <Download size={20} strokeWidth={2} aria-hidden="true" />
            {/* In a narrow column (a phone, the closing section beside the list) the
              chip moves to the line below: the name stays on one line. */}
            <span className="@max-md:hidden" data-cta-label>
              {cta.download}
            </span>
            <span className="@md:hidden" data-cta-label-short>
              {cta.download}
            </span>
          </a>
          <button
            type="button"
            className={`${button} download-split-caret`}
            aria-haspopup="menu"
            aria-expanded="false"
            aria-controls={menuId}
            aria-label={cta.moreSystems}
            data-cta-menu-button
          >
            <ChevronDown size={20} strokeWidth={2} aria-hidden="true" />
          </button>
          <DownloadMenu id={menuId} />
        </div>
        {children}
      </div>
      <p className="cta-meta">
        <span className="@md:hidden" data-cta-detail />
        <span className="tabular-nums" data-cta-meta>
          {cta.metaDefault}
        </span>
      </p>
      <p className="cta-note" data-cta-note hidden>
        <span data-cta-note-text />{' '}
        <a
          href="#download"
          className="text-link focus-ring"
          data-cta-alt
          hidden
        >
          {cta.notes.macIntelLink}
        </a>
      </p>
    </div>
  )
}
