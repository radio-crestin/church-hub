import { useTranslation } from 'react-i18next'

import type { SharedLibrary } from '../service/sharedLibraries'

/** One shared song library: its name (marked when unlisted), whose, how many songs, when last published. */
export function SharedLibraryRow({ library }: { library: SharedLibrary }) {
  const { t, i18n } = useTranslation('publicApp')
  const updated =
    library.updatedAt &&
    t('login.admin.libraries.updated', {
      date: new Intl.DateTimeFormat(i18n.language, {
        dateStyle: 'medium',
      }).format(new Date(library.updatedAt)),
    })
  const meta = [
    library.churchName ?? library.publisher ?? t('appName'),
    t('login.admin.libraries.songs', { count: library.songCount }),
    updated,
  ].filter(Boolean)

  return (
    <li
      className="flex min-h-14 flex-col justify-center gap-0.5 px-4 py-2.5"
      data-testid="shared-library"
    >
      <span className="flex min-w-0 items-center gap-2">
        <span className="truncate text-sm font-medium text-fg">
          {library.name}
        </span>
        <span className="shrink-0 rounded-md px-1.5 text-xs text-fg-label ring-1 ring-inset ring-line-strong">
          {library.listed
            ? t('login.admin.libraries.listed')
            : t('login.admin.libraries.unlisted')}
        </span>
      </span>
      <span className="text-xs text-fg-hint tabular-nums">
        {meta.join(' · ')}
      </span>
    </li>
  )
}
