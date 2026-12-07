import { ExternalLink } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { getServerPort } from '~/config'

/** Opens the server's API documentation (Scalar) in the browser. */
export function ApiDocsLink() {
  const { t } = useTranslation('settings')

  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="min-w-0 flex-1 basis-56">
        <h3 className="text-sm font-medium text-fg">
          {t('sections.apiDocs.title')}
        </h3>
        <p className="mt-0.5 text-xs text-fg-hint">
          {t('sections.apiDocs.description')}
        </p>
      </div>
      <a
        href={`http://localhost:${getServerPort()}/api/docs`}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex h-8 items-center gap-2 rounded-lg bg-primary px-3 text-sm font-medium text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-focus"
      >
        <ExternalLink size={16} strokeWidth={1.5} aria-hidden />
        {t('sections.apiDocs.link')}
      </a>
    </div>
  )
}
