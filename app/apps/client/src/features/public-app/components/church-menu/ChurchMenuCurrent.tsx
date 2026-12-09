import { useTranslation } from 'react-i18next'

import { usePermissions } from '~/provider/permissions-provider'
import { ChurchAvatar } from './ChurchAvatar'
import type { ChurchBinding } from '../../service/churchBinding'

/** The person's name in the church, unless it would only repeat the church's. */
export function personIn(churchName: string, userName: string | null) {
  return userName && userName !== churchName ? userName : ''
}

/** The church open here, at the menu's top: once, with who you are in it. */
export function ChurchMenuCurrent({ church }: { church: ChurchBinding }) {
  const { t } = useTranslation('sidebar')
  const { userName } = usePermissions()
  const name = church.churchName ?? t('churchMenu.unnamed')
  const person = personIn(name, userName)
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
        {person && (
          <span className="block truncate text-xs text-fg-hint">{person}</span>
        )}
      </span>
    </div>
  )
}
