import { Heart } from 'lucide-react'
import { Trans, useTranslation } from 'react-i18next'

import { SAMPLE_HYMNS } from '../../music/sampleHymns'
import { SettingsSection } from '../../settings'

const linkClass = 'text-focus hover:underline'

/** What the app bundles from others, with its licence and attribution. */
export function CreditsSection() {
  const { t } = useTranslation('settings')

  return (
    <SettingsSection
      title={t('sections.credits.title')}
      description={t('sections.credits.description')}
      icon={Heart}
    >
      <div
        data-testid="credits-bible-topics"
        className="p-4 border border-line rounded-xl"
      >
        <p className="text-sm font-medium text-fg">
          {t('sections.credits.bibleTopics.title')}
        </p>
        <p className="text-sm text-fg-label mt-1">
          <Trans
            t={t}
            i18nKey="sections.credits.bibleTopics.attribution"
            components={{
              source: (
                <a
                  href="https://www.openbible.info/topics/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className={linkClass}
                />
              ),
              licence: (
                <a
                  href="https://creativecommons.org/licenses/by/4.0/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className={linkClass}
                />
              ),
            }}
          />
        </p>
      </div>
      <div
        data-testid="credits-sample-hymns"
        className="mt-3 p-4 border border-line rounded-xl"
      >
        <p className="text-sm font-medium text-fg">
          {t('sections.credits.sampleHymns.title')}
        </p>
        <p className="text-sm text-fg-label mt-1">
          {t('sections.credits.sampleHymns.attribution')}
        </p>
        <ul className="mt-2 space-y-1.5">
          {SAMPLE_HYMNS.map((hymn) => (
            <li key={hymn.filename} className="text-sm text-fg-label">
              <span className="text-fg">{hymn.title}</span>, {hymn.artist} ·{' '}
              <a
                href={hymn.licence.url}
                target="_blank"
                rel="noopener noreferrer"
                className={linkClass}
              >
                {hymn.licence.name}
              </a>{' '}
              ·{' '}
              <a
                href={hymn.source}
                target="_blank"
                rel="noopener noreferrer"
                className={linkClass}
              >
                {t('sections.credits.sampleHymns.source')}
              </a>
            </li>
          ))}
        </ul>
      </div>
      <div
        data-testid="credits-ffmpeg"
        className="mt-3 p-4 border border-line rounded-xl"
      >
        <p className="text-sm font-medium text-fg">
          {t('sections.credits.ffmpeg.title')}
        </p>
        <p className="text-sm text-fg-label mt-1">
          <Trans
            t={t}
            i18nKey="sections.credits.ffmpeg.attribution"
            components={{
              source: (
                <a
                  href="https://ffmpeg.org/download.html"
                  target="_blank"
                  rel="noopener noreferrer"
                  className={linkClass}
                />
              ),
              licence: (
                <a
                  href="https://www.gnu.org/licenses/gpl-3.0.html"
                  target="_blank"
                  rel="noopener noreferrer"
                  className={linkClass}
                />
              ),
            }}
          />
        </p>
      </div>
    </SettingsSection>
  )
}
