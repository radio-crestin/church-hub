import { Download } from 'lucide-react'
import type { ReactNode } from 'react'

import { usePage } from './PageContext'

interface DownloadCtaProps {
  /** `inverse`: white on the blue download slab. */
  tone?: 'default' | 'inverse'
  /** Beside the button, such as the GitHub button. */
  children?: ReactNode
  /** A link to the list of every system under the button. */
  otherSystems?: boolean
}

/**
 * The page's primary action. Built pointing at the download list;
 * src/client/downloads.ts points it at the visitor's installer, says which
 * one ("Download for macOS (Apple Silicon)", version, size) and adds a note
 * when the browser cannot be sure (an Intel Mac, Windows on ARM, a phone).
 */
export function DownloadCta({
  tone = 'default',
  children,
  otherSystems = true,
}: DownloadCtaProps) {
  const { cta } = usePage().strings
  const inverse = tone === 'inverse'
  return (
    <div className={`cta ${inverse ? 'cta-inverse' : ''}`} data-cta>
      <div className="flex flex-wrap items-center gap-3">
        <a
          href="#download"
          className={`${inverse ? 'button-inverse' : 'button-primary'} button-xl focus-ring`}
          data-cta-link
        >
          <Download size={20} strokeWidth={2} aria-hidden="true" />
          {/* On phones the chip moves to the line below: the name stays on one line. */}
          <span className="max-sm:hidden" data-cta-label>
            {cta.download}
          </span>
          <span className="sm:hidden" data-cta-label-short>
            {cta.download}
          </span>
        </a>
        {children}
      </div>
      <p className="cta-meta">
        <span className="sm:hidden" data-cta-detail />
        <span className="tabular-nums" data-cta-meta>
          {cta.metaDefault}
        </span>
        {otherSystems && (
          <>
            <span aria-hidden="true"> · </span>
            <a href="#download" className="text-link focus-ring">
              {cta.otherSystems}
            </a>
          </>
        )}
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
