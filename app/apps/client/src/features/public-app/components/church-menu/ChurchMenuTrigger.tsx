import { ChevronsUpDown, Church } from 'lucide-react'
import { forwardRef } from 'react'
import { useTranslation } from 'react-i18next'

import { usePermissions } from '~/provider/permissions-provider'
import { ChurchAvatar } from './ChurchAvatar'
import { personIn } from './ChurchMenuCurrent'
import { useSwitcherChurches } from '../../hooks/useSwitcherChurches'
import { pageChurch } from '../../service/pageChurch'

interface ChurchMenuTriggerProps {
  isCollapsed: boolean
  open: boolean
  onClick: () => void
  /** The pointer or the focus reached the trigger: it may be opened next. */
  onReach: () => void
}

/** What the trigger says: the church and who you are in it, or a guest's way in. */
function useTriggerText() {
  const { t } = useTranslation('sidebar')
  const { userName } = usePermissions()
  const church = pageChurch()
  const account = useSwitcherChurches('', !church)
  if (church) {
    const title = church.churchName ?? t('churchMenu.unnamed')
    return {
      church: true,
      title,
      detail: personIn(title, userName),
      invites: false,
    }
  }
  const signedOut = !account.loading && !account.email
  const noChurch = account.email !== null && account.churches.length === 0
  return {
    church: false,
    title: t(noChurch ? 'churchMenu.guest.noChurch' : 'churchMenu.guest.title'),
    detail: account.email ?? (signedOut ? t('churchMenu.signIn') : ''),
    invites: signedOut,
  }
}

/**
 * The church menu's trigger, at the foot of the web app's sidebar where
 * the user row is on the desktop: the church's initials, its name and who
 * you are in it. A guest's reads "Choose your church", outlined while
 * signed out so the way in stands out. Collapsed: the mark alone.
 */
export const ChurchMenuTrigger = forwardRef<
  HTMLButtonElement,
  ChurchMenuTriggerProps
>(function ChurchMenuTrigger({ isCollapsed, open, onClick, onReach }, ref) {
  const { t } = useTranslation('sidebar')
  const text = useTriggerText()
  const hideWhenCollapsed = isCollapsed ? 'md:hidden' : ''

  return (
    <button
      ref={ref}
      type="button"
      onClick={onClick}
      onPointerEnter={onReach}
      onFocus={onReach}
      aria-haspopup="dialog"
      aria-expanded={open}
      aria-label={`${text.title} · ${t('churchMenu.label')}`}
      data-tooltip={isCollapsed ? text.title : undefined}
      className={`flex min-h-12 w-full items-center gap-2.5 rounded-lg px-1.5 py-1.5 text-left hover:bg-hover focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-focus aria-expanded:bg-selected md:min-h-13 ${
        text.invites ? 'ring-1 ring-inset ring-line-strong' : ''
      } ${isCollapsed ? 'md:justify-center' : ''}`}
      data-testid="church-menu"
    >
      {text.church ? (
        <ChurchAvatar name={text.title} />
      ) : (
        <span
          aria-hidden="true"
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-field"
        >
          <Church strokeWidth={1.5} className="h-4 w-4 text-fg-label" />
        </span>
      )}
      <span className={`min-w-0 flex-1 ${hideWhenCollapsed}`}>
        <span
          className="block truncate text-sm font-medium leading-5 text-fg"
          data-testid="church-menu-name"
        >
          {text.title}
        </span>
        {text.detail && (
          <span className="block truncate text-xs leading-4 text-fg-hint">
            {text.detail}
          </span>
        )}
      </span>
      <ChevronsUpDown
        strokeWidth={1.5}
        className={`h-4 w-4 shrink-0 text-fg-label ${hideWhenCollapsed}`}
      />
    </button>
  )
})
