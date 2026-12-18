import { useTranslation } from 'react-i18next'

/** A tab whose part of the work isn't built yet. */
export function RoomTabPlaceholder({ tab }: { tab: string }) {
  const { t } = useTranslation('mixing')
  return (
    <p className="text-sm text-fg-hint" data-testid={`room-tab-${tab}-soon`}>
      {t(`rooms.tabs.${tab}Hint`)}
    </p>
  )
}
