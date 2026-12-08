import { Plus } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { accountMenuIcon, accountMenuItem } from './accountMenuItem'
import { useHasOtherChurches } from '../hooks/useHasOtherChurches'
import { ADD_CHURCH_PATH } from '../service/loginPath'

/**
 * "Add a church" in the account menu, while the sidebar shows the church
 * as a plain header (no other church to switch to); with one, it is in
 * the church switcher instead.
 */
export function AddChurchItem() {
  const { t } = useTranslation('sidebar')
  if (useHasOtherChurches()) return null

  return (
    <a
      href={ADD_CHURCH_PATH}
      className={accountMenuItem}
      data-testid="account-menu-add-church"
    >
      <Plus strokeWidth={1.5} className={accountMenuIcon} />
      <span className="truncate">{t('churchSwitcher.add')}</span>
    </a>
  )
}
