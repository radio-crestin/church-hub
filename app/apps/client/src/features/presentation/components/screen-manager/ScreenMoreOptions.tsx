import { ChevronRight } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { ScreenSceneTemplates } from '~/features/slide-templates/components/ScreenSceneTemplates'
import { SwitchRow } from '~/ui/switch/SwitchRow'
import { PreviewScreenRadio } from './PreviewScreenRadio'
import { type ScreenSwitch, useSaveScreenSwitch } from '../../hooks'
import type { Screen } from '../../types'

interface ScreenMoreOptionsProps {
  screen: Screen
  /** The previews mirror this screen (chosen, or the main one by default). */
  isShownInPreviews: boolean
}

/** The options a church sets once, closed until asked for. */
export function ScreenMoreOptions({
  screen,
  isShownInPreviews,
}: ScreenMoreOptionsProps) {
  const { t } = useTranslation('settings')
  const switches = useSaveScreenSwitch()

  const switchRow = (key: ScreenSwitch, group: string, testId: string) => (
    <SwitchRow
      label={t(`sections.screens.${group}.label`)}
      description={t(`sections.screens.${group}.description`)}
      checked={screen[key]}
      onCheckedChange={(value) => switches.save(screen, key, value)}
      disabled={switches.isPending}
      testId={testId}
    />
  )

  return (
    <details data-testid="screen-group-advanced" className="group py-3">
      <summary className="-mx-2 flex cursor-pointer list-none items-start gap-1.5 rounded-lg px-2 py-1 transition-colors hover:bg-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-focus [&::-webkit-details-marker]:hidden">
        <ChevronRight
          size={16}
          strokeWidth={1.5}
          className="mt-0.5 shrink-0 text-fg-label transition-transform group-open:rotate-90"
        />
        <span className="min-w-0">
          <span className="block text-sm font-medium text-fg">
            {t('sections.screens.groups.more')}
          </span>
          <span className="mt-0.5 block text-xs text-fg-hint group-open:hidden">
            {t('sections.screens.groups.moreHint')}
          </span>
        </span>
      </summary>
      <div className="mt-1 divide-y divide-line/60 pl-5.5">
        {switchRow('openOnStartup', 'openOnStartup', 'screen-open-on-startup')}
        {switchRow('showChords', 'showChords', 'screen-show-chords')}
        {switchRow(
          'followsPresentation',
          'followsPresentation',
          'screen-follows-presentation',
        )}
        <PreviewScreenRadio screen={screen} checked={isShownInPreviews} />
        {switchRow('isFullscreen', 'fullscreen', 'screen-fullscreen')}
        {switchRow('alwaysOnTop', 'alwaysOnTop', 'screen-always-on-top')}
        <ScreenSceneTemplates screen={screen} />
      </div>
    </details>
  )
}
