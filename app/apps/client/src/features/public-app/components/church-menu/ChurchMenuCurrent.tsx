import { useTranslation } from 'react-i18next'

import { usePermissions } from '~/provider/permissions-provider'
import { ChurchAvatar } from './ChurchAvatar'
import type { ChurchBinding } from '../../service/churchBinding'

/** The person's name in the church, unless it would only repeat the church's. */
export function personIn(churchName: string, userName: string | null) {
  return userName && userName !== churchName ? userName : ''
}

interface ChurchMenuCurrentProps {
  church: ChurchBinding
  /** Where it is, when the account's list says (else who you are in it). */
  city: string | null
}

/**
 * The church open here, at the menu's top, once: with where it is (the
 * trigger under it already says who you are in it).
 */
export function ChurchMenuCurrent({ church, city }: ChurchMenuCurrentProps) {
  const { t } = useTranslation('sidebar')
  const { userName } = usePermissions()
  const name = church.churchName ?? t('churchMenu.unnamed')
  const detail = city ?? personIn(name, userName)
  return (
    <div
      className="flex min-h-12 items-center gap-2.5 px-1.5 py-1.5"
      data-testid="church-menu-current"
    >
      <ChurchAvatar name={name} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium text-fg">
          {name}
        </span>
        {detail && (
          <span className="block truncate text-xs text-fg-hint">{detail}</span>
        )}
      </span>
    </div>
  )
}
