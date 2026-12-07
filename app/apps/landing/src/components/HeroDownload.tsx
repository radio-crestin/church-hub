import { Download } from 'lucide-react'

import { usePage } from './PageContext'
import { fill } from '../i18n/fill'
import { formatReleaseDate } from '../release/formatReleaseDate'

/**
 * The page's one primary action. Rendered pointing at the download list;
 * src/client/downloads.ts points it at the visitor's installer.
 */
export function HeroDownload() {
  const { locale, strings, downloads } = usePage()
  const { hero } = strings
  const latest = downloads.latest
  return (
    <div className="stage-download">
      <a
        href="#download"
        className="button-primary focus-ring"
        data-hero-download
        data-template={hero.downloadFor}
      >
        <Download size={16} strokeWidth={1.5} aria-hidden="true" />
        <span data-hero-download-label>{hero.download}</span>
      </a>
      <p className="text-xs text-fg-hint">
        {latest && (
          <>
            <span
              className="tabular-nums"
              data-release-line
              data-template={hero.release}
            >
              {fill(hero.release, {
                version: latest.version,
                date: formatReleaseDate(latest.publishedAt, locale),
              })}
            </span>
            {' · '}
          </>
        )}
        <a href="#download" className="text-link focus-ring">
          {hero.allSystems}
        </a>
      </p>
    </div>
  )
}
