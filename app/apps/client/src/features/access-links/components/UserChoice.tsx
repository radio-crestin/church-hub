import { useTranslation } from 'react-i18next'

import type { UserWithPermissions } from '~/features/users/types'

interface UserChoiceProps {
  users: UserWithPermissions[]
  userId: number | null
  onChange: (userId: number) => void
  labelledBy: string
}

const initial = (name: string) => name.trim().charAt(0).toUpperCase() || '?'

/** The active users, each with their role, to pick who the link signs in as. */
export function UserChoice({
  users,
  userId,
  onChange,
  labelledBy,
}: UserChoiceProps) {
  const { t } = useTranslation('settings')
  return (
    <div
      role="radiogroup"
      aria-labelledby={labelledBy}
      data-testid="access-user-choice"
      className="flex max-h-64 flex-col gap-0.5 overflow-y-auto"
    >
      {users.map((user) => {
        const checked = user.id === userId
        const role = user.isSuperAdmin
          ? t('users:superAdmin')
          : user.roleName &&
            t(`sections.users.roles.${user.roleName}`, user.roleName)
        return (
          <button
            key={user.id}
            type="button"
            role="radio"
            aria-checked={checked}
            onClick={() => onChange(user.id)}
            data-testid="access-user-option"
            data-user-id={user.id}
            className={`flex min-h-11 items-center gap-3 rounded-lg px-2 text-left transition-colors focus:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-focus ${
              checked
                ? 'bg-selected shadow-[inset_0_0_0_1px_var(--color-line-strong)]'
                : 'hover:bg-hover'
            }`}
          >
            <span
              aria-hidden
              className="flex size-8 shrink-0 items-center justify-center rounded-full bg-field text-sm font-medium text-fg-label"
            >
              {initial(user.name)}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm text-fg">
                {user.name}
              </span>
              {role && (
                <span className="block truncate text-xs text-fg-hint">
                  {role}
                </span>
              )}
            </span>
          </button>
        )
      })}
    </div>
  )
}
