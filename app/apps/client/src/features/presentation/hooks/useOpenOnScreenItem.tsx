import { MonitorPlay } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import type { ActionMenuItem } from '~/ui/menu'

/**
 * The way to what is on the screens, as rows of a page's ⋯ menu on a phone;
 * a wider header has it as a button (OpenOnScreenButton). None while nothing
 * of the page's kind is there.
 */
export function useOpenOnScreenItem(
  onScreen: { itemLabel: string; onOpen: () => void; testId: string } | null,
): ActionMenuItem[] {
  const { t } = useTranslation('presentation')
  if (!onScreen) return []
  return [
    {
      id: 'open-on-screen',
      label: t('openOnScreen.label', { item: onScreen.itemLabel }),
      icon: <MonitorPlay strokeWidth={1.5} className="text-live" />,
      onSelect: onScreen.onOpen,
      testId: onScreen.testId,
    },
  ]
}
