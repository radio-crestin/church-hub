import { useTranslation } from 'react-i18next'

import type { S3StorageInput } from '~/features/s3-storage'
import { streamUrlPreview } from '../utils/streamUrlPreview'

/** An example folder name: the stream's date, time and id. */
const EXAMPLE_FOLDER = '2026-12-13_10-00_4f1c09b27ae35d8816c2a90be7d3f654'

/** Where each stream's HLS will be, as the form now reads. */
export function StreamUrlPreview({ form }: { form: S3StorageInput }) {
  const { t } = useTranslation('livestream')
  const url = streamUrlPreview(form, EXAMPLE_FOLDER)
  if (!url) return null

  return (
    <div className="space-y-1">
      <p className="text-sm font-medium text-fg-body">
        {t('hls.storage.preview')}
      </p>
      <code
        data-testid="hls-url-preview"
        className="block break-all rounded-lg bg-field px-3 py-1.5 font-mono text-xs text-fg"
      >
        {url}
      </code>
      <p className="text-xs text-fg-hint">{t('hls.storage.previewHint')}</p>
    </div>
  )
}
