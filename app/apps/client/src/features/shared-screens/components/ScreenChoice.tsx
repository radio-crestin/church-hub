import { useId } from 'react'
import { useTranslation } from 'react-i18next'

import { ScreenThumbnail } from '~/features/presentation/components/ScreenThumbnail'
import { useScreens } from '~/features/presentation/hooks/useScreens'

interface ScreenChoiceProps {
  screenId: number | null
  onChange: (screenId: number) => void
}

/**
 * Every screen as a card with a live picture of what it shows, its name and
 * its type, to pick the one to share (radio buttons: arrows move the pick).
 */
export function ScreenChoice({ screenId, onChange }: ScreenChoiceProps) {
  const { t } = useTranslation()
  const name = useId()
  const { data: screens = [] } = useScreens()

  return (
    <fieldset
      data-testid="share-screen-choice"
      className="grid grid-cols-2 gap-2"
    >
      <legend className="sr-only">
        {t('settings:sections.screens.share.screen')}
      </legend>
      {screens.map((screen) => (
        <label
          key={screen.id}
          data-testid="share-screen-option"
          data-screen-id={screen.id}
          className="flex min-w-0 cursor-pointer flex-col gap-2 rounded-[10px] p-2 transition-colors hover:bg-hover has-[:checked]:bg-selected has-[:checked]:shadow-[inset_0_0_0_1px_var(--color-line-strong)] has-[:focus-visible]:ring-1 has-[:focus-visible]:ring-inset has-[:focus-visible]:ring-focus"
        >
          <input
            type="radio"
            name={name}
            value={screen.id}
            checked={screen.id === screenId}
            onChange={() => onChange(screen.id)}
            className="sr-only"
          />
          <ScreenThumbnail screenId={screen.id} />
          <span className="min-w-0 px-0.5">
            <span className="block truncate text-sm text-fg">
              {screen.name}
            </span>
            <span className="block truncate text-xs text-fg-hint">
              {t(`presentation:screens.screenTypes.${screen.type}`)}
            </span>
          </span>
        </label>
      ))}
    </fieldset>
  )
}
