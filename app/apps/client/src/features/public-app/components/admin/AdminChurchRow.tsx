import { Loader2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import type { MemberChurch } from '../../service/webSignIn'
import { countryName } from '../../utils/countryName'

interface AdminChurchRowProps {
  church: MemberChurch
  /** Being opened: the row waits, with a spinner. */
  opening: boolean
  onOpen: (church: MemberChurch) => void
}

/**
 * One church in a super admin's list: its name (marked when the admin is
 * one of its users), its place, whom it opens as and its size; a tap opens
 * it. A church with no active super admin can't be opened by an admin.
 */
export function AdminChurchRow({
  church,
  opening,
  onOpen,
}: AdminChurchRowProps) {
  const { t, i18n } = useTranslation('churches')
  const place = [
    church.city,
    church.country && countryName(church.country, i18n.language),
  ]
    .filter(Boolean)
    .join(', ')
  const meta = [
    place,
    church.userName
      ? t('asUser', { name: church.userName })
      : t('admin.noSuperAdmin'),
    t('admin.users', { count: church.userCount }),
    t('admin.devices', { count: church.deviceCount }),
  ].filter(Boolean)

  return (
    <li>
      <button
        type="button"
        disabled={!church.userName || opening}
        aria-busy={opening}
        onClick={() => onOpen(church)}
        className="flex min-h-14 w-full flex-col items-start justify-center gap-0.5 px-4 py-2.5 text-left hover:bg-hover disabled:cursor-not-allowed disabled:hover:bg-transparent focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-focus"
        data-testid="admin-church"
        data-access={church.access}
      >
        <span className="flex w-full min-w-0 items-center gap-2">
          <span
            className={`truncate text-sm font-medium ${church.userName ? 'text-fg' : 'text-fg-hint'}`}
          >
            {church.name}
          </span>
          {opening && (
            <Loader2
              strokeWidth={1.5}
              className="h-4 w-4 shrink-0 animate-spin text-fg-label"
            />
          )}
          {church.access === 'member' && (
            <span className="shrink-0 rounded-md px-1.5 text-xs text-fg-label ring-1 ring-inset ring-line-strong">
              {t('admin.yours')}
            </span>
          )}
        </span>
        <span className="text-xs text-fg-hint tabular-nums">
          {meta.join(' · ')}
        </span>
      </button>
    </li>
  )
}
