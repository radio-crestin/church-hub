import { useTranslation } from 'react-i18next'

/**
 * A source's preview: a shimmer while it is being captured (`undefined`),
 * then the picture, or "No preview" when there is none (`null`).
 */
export function SourceThumbnail({ url }: { url: string | null | undefined }) {
  const { t } = useTranslation('presentation')
  if (url === undefined) {
    return (
      <div
        data-testid="source-thumbnail-loading"
        aria-hidden="true"
        className="aspect-video bg-field preview-shimmer"
      />
    )
  }
  return (
    <div className="aspect-video bg-field flex items-center justify-center">
      {url ? (
        <img src={url} alt="" className="w-full h-full object-contain" />
      ) : (
        <span className="text-xs text-fg-hint">
          {t('controlRoom.screenShare.picker.noPreview')}
        </span>
      )}
    </div>
  )
}
