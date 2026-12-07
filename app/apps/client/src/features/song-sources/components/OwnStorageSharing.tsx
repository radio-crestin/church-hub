import { ChevronDown } from 'lucide-react'
import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { PublicationsSection } from './PublicationsSection'
import { S3StorageSection } from './S3StorageSection'

/**
 * Sharing categories through the church's own S3 bucket: the advanced way,
 * folded away so the page stays simple for everyone else.
 */
export function OwnStorageSharing() {
  const { t } = useTranslation('songDiscovery')
  const [open, setOpen] = useState(false)
  const contentId = useId()

  return (
    <div>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={contentId}
        onClick={() => setOpen(!open)}
        className="flex w-full items-center gap-2 rounded-lg text-left focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-focus"
      >
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold text-fg">
            {t('songSources.advanced.title')}
          </span>
          <span className="mt-0.5 block text-sm text-fg-hint">
            {t('songSources.advanced.description')}
          </span>
        </span>
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-fg-label ${open ? 'rotate-180' : ''}`}
          strokeWidth={1.5}
        />
      </button>
      {open && (
        <div
          id={contentId}
          className="mt-4 space-y-6 border-t border-line pt-4"
        >
          <S3StorageSection />
          <PublicationsSection />
        </div>
      )}
    </div>
  )
}
