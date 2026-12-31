import { DownloadCta } from './DownloadCta'
import { usePage } from './PageContext'
import { fill } from '../i18n/fill'
import { installerVersion } from '../release/describeInstaller'
import { formatReleaseDate } from '../release/formatReleaseDate'
import { installerHref } from '../release/installerHref'
import { isOffered } from '../release/isOffered'
import { lacksLinux } from '../release/lacksLinux'
import { PLATFORMS, type Platform } from '../release/pickDownloads'

function DownloadRow({ platform }: { platform: Platform }) {
  const { locale, strings, downloads } = usePage()
  const { download, systems } = strings
  const system = systems[platform]
  const installer = downloads.byPlatform[platform]
  return (
    <li
      className="download-row"
      data-platform={platform}
      hidden={!isOffered(platform, downloads)}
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
                {installerVersion(strings, installer, locale)}
              </span>
            </>
          )}
        </p>
      </div>
      <a
        href={installerHref(platform, installer)}
        className="button-secondary focus-ring shrink-0"
        data-download={platform}
      >
        {fill(download.button, { format: system.format })}
      </a>
    </li>
  )
}

/** The close: the visitor's installer on the blue slab, and every other one. */
export function DownloadSection() {
  const { locale, strings, downloads } = usePage()
  const { download } = strings
  const latest = downloads.latest
  const noLinux = lacksLinux(downloads)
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
            )}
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
          <div className="border-t border-line px-5 py-5 text-sm text-fg-label">
            <p data-linux-note="file" hidden={noLinux}>
              {download.linuxNote}
            </p>
            <p data-linux-note="none" hidden={!noLinux}>
              {strings.cta.notes.linuxNone}
            </p>
          </div>
        </div>
      </div>
    </section>
  )
}
