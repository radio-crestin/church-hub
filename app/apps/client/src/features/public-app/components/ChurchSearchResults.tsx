import { useTranslation } from 'react-i18next'

import { ListMessage } from './ListMessage'
import type { FoundChurch } from '../service/searchPublicChurches'
import { countryName } from '../utils/countryName'

interface ChurchSearchResultsProps {
  churches: FoundChurch[]
  selected: string | null
  onSelect: (church: FoundChurch) => void
}

/** The churches a search found; picking one names it in the instructions. */
export function ChurchSearchResults({
  churches,
  selected,
  onSelect,
}: ChurchSearchResultsProps) {
  const { t, i18n } = useTranslation('publicApp')
  if (churches.length === 0) {
    return <ListMessage>{t('login.join.noResults')}</ListMessage>
  }
  return (
    <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-panel">
      {churches.map((church) => (
        <li key={church.slug}>
          <button
            type="button"
            aria-pressed={selected === church.slug}
            onClick={() => onSelect(church)}
            className="flex min-h-14 w-full flex-col items-start justify-center gap-0.5 px-4 py-2.5 text-left hover:bg-hover aria-pressed:bg-selected focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-focus"
            data-testid="join-church-result"
          >
            <span className="text-sm font-medium text-fg">{church.name}</span>
            <span className="text-xs text-fg-hint">
              {church.city}, {countryName(church.country, i18n.language)}
            </span>
          </button>
        </li>
      ))}
    </ul>
  )
}
