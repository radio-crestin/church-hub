import { Link } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { isWebApp } from '~/config'
import type { ActionMenuItem } from '~/ui/menu'
import { useToast } from '~/ui/toast'
import { appLinkOf } from '../service/appLinkOf'
import type { LinkedKind } from '../service/findLocalId'

/**
 * "Copy link" for a synced item's action menu, on the web app: its address
 * by the church's uuid, which opens the same item on every device of the
 * church, for its people only. None elsewhere (a computer's address is
 * its own) or before the item is known.
 */
export function useCopyAppLinkAction(
  kind: LinkedKind,
  uuid: string | undefined,
): ActionMenuItem | null {
  const { t } = useTranslation('common')
  const { showToast } = useToast()
  if (!isWebApp || !uuid) return null
  return {
    id: 'copy-app-link',
    label: t(`linkedItem.${kind}.copyLink`),
    icon: <Link size={16} strokeWidth={1.5} />,
    onSelect: async () => {
      try {
        await navigator.clipboard.writeText(appLinkOf(kind, uuid))
        showToast(t(`linkedItem.${kind}.copied`), 'success')
      } catch {
        showToast(t('linkedItem.copyFailed'), 'error')
      }
    },
    testId: 'copy-app-link',
  }
}
