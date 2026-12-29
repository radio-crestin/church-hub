import { useTranslation } from 'react-i18next'

/** The control room's lamp: something is on the screens right now, or not. */
export function LiveLamp({ isLive }: { isLive: boolean }) {
  const { t } = useTranslation('common')
  return (
    <div
      data-testid="control-room-live"
      data-live={isLive ? 'true' : 'false'}
      className="flex items-center gap-1.5 h-8 px-2"
    >
      <span
        className={`w-1.5 h-1.5 rounded-full ${isLive ? 'bg-live' : 'bg-fg-hint'}`}
      />
      <span
        className={`text-xs font-medium ${isLive ? 'text-live' : 'text-fg-hint'}`}
      >
        {t('indicators.live')}
      </span>
    </div>
  )
}
