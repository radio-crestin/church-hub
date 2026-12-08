import { DownloadCta } from './DownloadCta'
import { usePage } from './PageContext'
import { fill } from '../i18n/fill'
import { installerVersion } from '../release/describeInstaller'
import { formatReleaseDate } from '../release/formatReleaseDate'
import { installerHref } from '../release/installerHref'
import {
  OPTIONAL_PLATFORMS,
  PLATFORMS,
  type Platform,
} from '../release/pickDownloads'
import { RELEASES_URL } from '../site'

function DownloadRow({ platform }: { platform: Platform }) {
  const { locale, strings, downloads } = usePage()
  const { download, systems } = strings
  const system = systems[platform]
  const installer = downloads.byPlatform[platform]
  const button = fill(download.button, { format: system.format })
  return (
    <li
      className="download-row"
      data-platform={platform}
      // A system no release builds yet appears once GitHub has it.
      hidden={!installer && OPTIONAL_PLATFORMS.includes(platform)}
    >
      <div className="min-w-0">
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 font-semibold text-fg">
          {system.name}
          <span className="your-system">{download.yourSystem}</span>
        </p>
        <p className="mt-0.5 text-sm text-fg-hint">
          {system.detail}
          {installer && (
            <>
              <span aria-hidden="true"> · </span>
              <span className="tabular-nums" data-download-version>
                {installerVersion(installer, locale)}
              </span>
              {installer.prerelease && ` · ${download.testVersion}`}
            </>
          )}
        </p>
      </div>
      <a
        href={installerHref(installer)}
        className="button-secondary focus-ring shrink-0"
        data-download={platform}
        data-label={button}
      >
        {installer ? button : download.unavailable}
      </a>
    </li>
  )
}

/** The close: the visitor's installer on the blue slab, and every other one. */
export function DownloadSection() {
  const { locale, strings, downloads } = usePage()
  const { download } = strings
  const latest = downloads.latest
  return (
    <section
      id="download"
      aria-labelledby="download-title"
      className="section page-x scroll-mt-16"
    >
      <div className="download-slab mx-auto max-w-[76rem]">
        <div className="lg:col-span-5">
          <h2 id="download-title" className="heading-1 text-white">
            {download.title}
          </h2>
          <p className="mt-4 text-lg leading-relaxed text-white">
            {download.body}
          </p>
          <div className="mt-8">
            <DownloadCta tone="inverse" />
          </div>
          <p className="mt-8 text-sm text-white">
            {latest && (
              <span
                className="tabular-nums"
                data-release-line
                data-template={download.release}
              >
                {fill(download.release, {
                  version: latest.version,
                  date: formatReleaseDate(latest.publishedAt, locale),
                })}
              </span>
            )}{' '}
            <a href={RELEASES_URL} className="link-inverse focus-ring">
              {download.allReleases}
            </a>
          </p>
        </div>
        <div className="download-panel lg:col-span-7">
          <h3 className="px-5 pt-5 text-sm font-medium text-fg-hint">
            {download.listLabel}
          </h3>
          <ul className="mt-2 divide-y divide-line">
            {PLATFORMS.map((platform) => (
              <DownloadRow key={platform} platform={platform} />
            ))}
          </ul>
          <div className="space-y-3 border-t border-line px-5 py-5 text-sm text-fg-label">
            <p>
              {download.macNote}{' '}
              <code className="code mt-2 block w-fit max-w-full overflow-x-auto whitespace-nowrap">
                xattr -c /Applications/church-hub.app
              </code>
            </p>
            <p>{download.linuxNote}</p>
          </div>
        </div>
      </div>
    </section>
  )
}
