import { Edit } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { TemplatePicker } from '~/features/slide-templates/components/TemplatePicker'
import { useSlideTemplate } from '~/features/slide-templates/hooks/useSlideTemplates'
import { Button } from '~/ui/button/Button'
import { useToast } from '~/ui/toast/useToast'
import { SettingsGroup } from './SettingsGroup'
import { useUpsertScreen } from '../../hooks'
import type { Screen } from '../../types'

/** Named under the theme; the rest are counted. */
const MAX_NAMES = 3

interface ScreenThemeSectionProps {
  screen: Screen
  /** Who else draws with its theme. */
  others: string[]
  /** Opens its theme in the editor. */
  onEdit: () => void
}

/**
 * The screen's theme: the one it draws with, a click to choose another, and
 * the button that edits it beside it. One line says what editing it reaches.
 */
export function ScreenThemeSection({
  screen,
  others,
  onEdit,
}: ScreenThemeSectionProps) {
  const { t } = useTranslation(['settings', 'presentation'])
  const { showToast } = useToast()
  const upsertScreen = useUpsertScreen()
  const { data: template } = useSlideTemplate(screen.templateId)

  const chooseTheme = async (templateId: number | null) => {
    if (templateId === null) return
    try {
      await upsertScreen.mutateAsync({
        id: screen.id,
        name: screen.name,
        type: screen.type,
        templateId,
      })
      showToast(t('presentation:templates.toast.changed'), 'success')
    } catch {
      showToast(t('presentation:templates.toast.error'), 'error')
    }
  }

  const more = others.length - MAX_NAMES
  const reach = template?.bundledKey
    ? t('sections.screens.theme.builtIn')
    : others.length > 0 &&
      t(
        `sections.screens.theme.${more > 0 ? 'sharedWithMore' : 'sharedWith'}`,
        {
          names: others.slice(0, MAX_NAMES).join(', '),
          more,
        },
      )

  return (
    <SettingsGroup
      title={t('sections.screens.groups.theme')}
      testId="screen-group-theme"
    >
      <div className="mt-2 flex flex-wrap items-center gap-2 @md:gap-3">
        <div className="min-w-44 max-w-md flex-1">
          <TemplatePicker
            variant="large"
            value={screen.templateId}
            onChange={chooseTheme}
            disabled={upsertScreen.isPending}
            testId="screen-theme-picker"
          />
        </div>
        <Button
          variant="secondary"
          size="sm"
          onClick={onEdit}
          aria-label={t('sections.screens.actions.edit')}
          data-tooltip={t('sections.screens.actions.editTooltip')}
          data-testid="screen-edit-theme"
          className="shrink-0"
        >
          <Edit size={16} strokeWidth={1.5} />
          <span className="@md:hidden">
            {t('presentation:templates.actions.edit')}
          </span>
          <span className="hidden @md:inline">
            {t('sections.screens.actions.edit')}
          </span>
        </Button>
      </div>
      {reach && (
        <p
          data-testid="screen-theme-reach"
          className="mt-2 text-xs text-fg-hint"
        >
          {reach}
        </p>
      )}
    </SettingsGroup>
  )
}
