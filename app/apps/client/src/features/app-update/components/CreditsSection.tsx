import { Heart } from 'lucide-react'
import { Trans, useTranslation } from 'react-i18next'

import { SAMPLE_HYMNS } from '../../music/sampleHymns'
import { SettingsSection } from '../../settings'
import { ARRAYREF_LICENSE } from '../arrayrefLicense'
import { OPUS_LICENSE } from '../opusLicense'

const linkClass = 'text-focus hover:underline'
// Trans components are named <site>, not <source>: source is an HTML void element, so <source>text</source> renders an empty link.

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
              site: (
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
              site: (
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
      <div
        data-testid="credits-audio-process"
        className="mt-3 p-4 border border-line rounded-xl"
      >
        <p className="text-sm font-medium text-fg">
          {t('sections.credits.audioProcess.title')}
        </p>
        <p className="text-sm text-fg-label mt-1">
          <Trans
            t={t}
            i18nKey="sections.credits.audioProcess.attribution"
            components={{
              site: (
                <a
                  href="https://github.com/radio-crestin/church-hub/tree/main/app/tauri/crates"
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
      <div
        data-testid="credits-opus"
        className="mt-3 p-4 border border-line rounded-xl"
      >
        <p className="text-sm font-medium text-fg">
          {t('sections.credits.opus.title')}
        </p>
        <p className="text-sm text-fg-label mt-1">
          <Trans
            t={t}
            i18nKey="sections.credits.opus.attribution"
            components={{
              site: (
                <a
                  href="https://opus-codec.org/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className={linkClass}
                />
              ),
              decoder: (
                <a
                  href="https://github.com/eshaz/wasm-audio-decoders"
                  target="_blank"
                  rel="noopener noreferrer"
                  className={linkClass}
                />
              ),
            }}
          />
        </p>
        <details className="mt-2">
          <summary className="flex min-h-11 cursor-pointer items-center text-sm text-fg-label hover:text-fg focus:outline-none focus-visible:ring-1 focus-visible:ring-focus rounded-md">
            {t('sections.credits.opus.license')}
          </summary>
          <pre
            lang="en"
            className="mt-1 max-h-64 overflow-auto whitespace-pre-wrap rounded-lg bg-field p-3 text-xs text-fg-label"
          >
            {OPUS_LICENSE}
          </pre>
        </details>
        <p
          data-testid="credits-arrayref"
          className="text-sm text-fg-label mt-2"
        >
          <Trans
            t={t}
            i18nKey="sections.credits.opus.arrayref"
            components={{
              site: (
                <a
                  href="https://github.com/droundy/arrayref"
                  target="_blank"
                  rel="noopener noreferrer"
                  className={linkClass}
                />
              ),
            }}
          />
        </p>
        <details className="mt-2">
          <summary className="flex min-h-11 cursor-pointer items-center text-sm text-fg-label hover:text-fg focus:outline-none focus-visible:ring-1 focus-visible:ring-focus rounded-md">
            {t('sections.credits.opus.arrayrefLicense')}
          </summary>
          <pre
            lang="en"
            className="mt-1 max-h-64 overflow-auto whitespace-pre-wrap rounded-lg bg-field p-3 text-xs text-fg-label"
          >
            {ARRAYREF_LICENSE}
          </pre>
        </details>
      </div>
    </SettingsSection>
  )
}
