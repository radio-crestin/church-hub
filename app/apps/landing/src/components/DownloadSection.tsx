import { usePage } from './PageContext'
import { fill } from '../i18n/fill'
import { formatReleaseDate } from '../release/formatReleaseDate'
import { PLATFORMS, type Platform } from '../release/pickDownloads'
import { RELEASES_URL } from '../site'

function DownloadRow({ platform }: { platform: Platform }) {
  const { strings, downloads } = usePage()
  const { download } = strings
  const system = download.systems[platform]
  const installer = downloads.byPlatform[platform]
  return (
    <li className="download-row" data-platform={platform}>
      <div className="min-w-0">
        <p className="flex flex-wrap items-center gap-x-2 text-base font-medium text-fg">
          {system.name}
          <span className="your-system" data-your-system hidden>
            {download.yourSystem}
          </span>
        </p>
        <p className="text-sm text-fg-hint">
          {system.detail}
          {installer && (
            <span className="tabular-nums" data-download-version>
              {` · v${installer.version}`}
              {installer.prerelease && ` · ${download.testVersion}`}
            </span>
          )}
        </p>
      </div>
      <a
        href={installer?.url ?? RELEASES_URL}
        className="button-secondary focus-ring shrink-0"
        data-download={platform}
        data-os-name={system.name}
        data-label={system.button}
      >
        {installer ? system.button : download.unavailable}
      </a>
    </li>
  )
}

/** Every installer of the latest release, the visitor's system first in line. */
export function DownloadSection() {
  const { locale, strings, downloads } = usePage()
  const { download } = strings
  const latest = downloads.latest
  return (
    <section
      id="download"
      aria-labelledby="download-title"
      className="page-x scroll-mt-4 pb-24 md:pb-32"
    >
      <div className="mx-auto grid max-w-[75rem] gap-8 md:grid-cols-12 md:gap-12">
        <div className="md:col-span-5">
          <h2 id="download-title" className="heading-2">
            {download.title}
          </h2>
          <p className="body-text mt-3">{download.body}</p>
          <p className="mt-6 text-sm text-fg-hint">
            {latest && (
              <span
                className="tabular-nums"
                data-release-line
                data-template={download.release}
              >
                {fill(download.release, {
                  version: latest.version,
                  date: formatReleaseDate(latest.publishedAt, locale),
                })}{' '}
              </span>
            )}
            <a href={RELEASES_URL} className="text-link focus-ring">
              {download.allReleases}
            </a>
          </p>
          <p className="body-text mt-6 text-sm" data-phone-note hidden>
            {download.phoneNote}
          </p>
        </div>
        <div className="md:col-span-7">
          <ul className="panel divide-y divide-line overflow-hidden">
            {PLATFORMS.map((platform) => (
              <DownloadRow key={platform} platform={platform} />
            ))}
          </ul>
          <div className="mt-6 space-y-3 text-sm text-fg-label">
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
