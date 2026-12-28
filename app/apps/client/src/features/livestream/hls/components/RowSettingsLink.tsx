import { Link, type LinkProps } from '@tanstack/react-router'

import { usePermissions } from '~/provider/permissions-provider'

/** To the settings page that puts a row right, for who may open it. */
export function RowSettingsLink({
  to,
  testId,
  children,
}: {
  to: LinkProps['to']
  testId?: string
  children: string
}) {
  const { hasPermission } = usePermissions()
  if (!hasPermission('settings.view')) return null
  return (
    <Link
      to={to}
      data-testid={testId}
      className="inline-flex h-8 min-w-0 items-center rounded-lg bg-field px-3 text-sm font-medium text-fg hover:bg-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus touch:min-h-11"
    >
      <span className="truncate">{children}</span>
    </Link>
  )
}
