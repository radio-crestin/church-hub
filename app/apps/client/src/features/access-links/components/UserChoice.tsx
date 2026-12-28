import { useId, useRef } from 'react'
import { useTranslation } from 'react-i18next'

import type { UserWithPermissions } from '~/features/users/types'
import { useEffectOnChange } from '~/hooks/useEffectOnChange'
import { smoothScrollIntoView } from '~/ui/scroll/smoothScrollIntoView'

interface UserChoiceProps {
  users: UserWithPermissions[]
  userId: number | null
  onChange: (userId: number) => void
}

const initial = (name: string) => name.trim().charAt(0).toUpperCase() || '?'

/**
 * The active users, each with their role (or how many permissions of their
 * own they hold), to pick who the link signs in as. Radio buttons: arrows
 * move the pick.
 */
export function UserChoice({ users, userId, onChange }: UserChoiceProps) {
  const { t } = useTranslation()
  const name = useId()
  const listRef = useRef<HTMLFieldSetElement>(null)
  // A user just added lands somewhere in the list: keep the pick in sight.
  useEffectOnChange(() => {
    if (userId === null || !users.some((user) => user.id === userId)) return
    const row = listRef.current?.querySelector<HTMLElement>(
      `[data-user-id="${userId}"]`,
    )
    if (row) smoothScrollIntoView(row, 'nearest')
  }, [userId, users])
  const describe = (user: UserWithPermissions) => {
    if (user.isSuperAdmin) return t('users:superAdmin')
    if (user.roleName) {
      return t(`settings:sections.users.roles.${user.roleName}`, user.roleName)
    }
    return t('settings:sections.sharing.access.permissions', {
      count: user.permissions.length,
    })
  }

  return (
    <fieldset
      ref={listRef}
      data-testid="access-user-choice"
      className="flex max-h-64 flex-col gap-0.5 overflow-y-auto"
    >
      <legend className="sr-only">
        {t('settings:sections.sharing.access.user')}
      </legend>
      {users.map((user) => (
        <label
          key={user.id}
          data-testid="access-user-option"
          data-user-id={user.id}
          className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg px-2 transition-colors hover:bg-hover has-[:checked]:bg-selected has-[:checked]:shadow-[inset_0_0_0_1px_var(--color-line-strong)] has-[:focus-visible]:ring-1 has-[:focus-visible]:ring-inset has-[:focus-visible]:ring-focus"
        >
          <input
            type="radio"
            name={name}
            value={user.id}
            checked={user.id === userId}
            onChange={() => onChange(user.id)}
            className="sr-only"
          />
          <span
            aria-hidden
            className="flex size-8 shrink-0 items-center justify-center rounded-full bg-field text-sm font-medium text-fg-label"
          >
            {initial(user.name)}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm text-fg">{user.name}</span>
            <span className="block truncate text-xs text-fg-hint">
              {describe(user)}
            </span>
          </span>
        </label>
      ))}
    </fieldset>
  )
}
