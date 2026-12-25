import { useTranslation } from 'react-i18next'

type Notice = 'videoGone' | 'linkGone' | 'offline'

/** Why a public video page has nothing to show. */
export function VideoNotice({ notice }: { notice: Notice }) {
  const { t } = useTranslation('videos')
  return (
    <div
      role="status"
      data-testid={`video-notice-${notice}`}
      className="mx-auto flex max-w-sm flex-col items-center gap-2 px-4 py-20 text-center"
    >
      <h1 className="text-balance text-lg font-semibold text-fg">
        {t(`notice.${notice}.title`)}
      </h1>
      <p className="text-balance text-sm text-fg-label">
        {t(`notice.${notice}.hint`)}
      </p>
    </div>
  )
}
