import { useTranslation } from 'react-i18next'

import { ScreenThumbnail } from '~/features/presentation/components/ScreenThumbnail'
import { useScreens } from '~/features/presentation/hooks/useScreens'

interface ScreenChoiceProps {
  screenId: number | null
  onChange: (screenId: number) => void
  /** Names the group for screen readers. */
  labelledBy: string
}

/**
 * Every screen as a card with a live picture of what it shows, its name and
 * its type, to pick the one to share.
 */
export function ScreenChoice({
  screenId,
  onChange,
  labelledBy,
}: ScreenChoiceProps) {
  const { t } = useTranslation('presentation')
  const { data: screens = [] } = useScreens()

  return (
    <div
      role="radiogroup"
      aria-labelledby={labelledBy}
      data-testid="share-screen-choice"
      className="grid grid-cols-2 gap-2"
    >
      {screens.map((screen) => {
        const checked = screen.id === screenId
        return (
          <button
            key={screen.id}
            type="button"
            role="radio"
            aria-checked={checked}
            onClick={() => onChange(screen.id)}
            data-testid="share-screen-option"
            data-screen-id={screen.id}
            className={`flex min-w-0 flex-col gap-2 rounded-[10px] p-2 text-left transition-colors focus:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-focus ${
              checked
                ? 'bg-selected shadow-[inset_0_0_0_1px_var(--color-line-strong)]'
                : 'hover:bg-hover'
            }`}
          >
            <ScreenThumbnail screenId={screen.id} />
            <span className="min-w-0 px-0.5">
              <span className="block truncate text-sm text-fg">
                {screen.name}
              </span>
              <span className="block truncate text-xs text-fg-hint">
                {t(`screens.screenTypes.${screen.type}`)}
              </span>
            </span>
          </button>
        )
      })}
    </div>
  )
}
