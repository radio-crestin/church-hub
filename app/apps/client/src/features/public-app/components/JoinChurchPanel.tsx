import { useQuery } from '@tanstack/react-query'
import { Search } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useDebouncedValue } from '~/hooks/useDebouncedValue'
import { Button } from '~/ui/button/Button'
import { Input } from '~/ui/input'
import { Label } from '~/ui/label'
import { ChurchSearchResults } from './ChurchSearchResults'
import { JoinInstructions } from './JoinInstructions'
import { ListMessage } from './ListMessage'
import {
  type FoundChurch,
  searchPublicChurches,
} from '../service/searchPublicChurches'
import { joinPathOf } from '../utils/joinPathOf'

const BASE = import.meta.env.BASE_URL
/** The backend searches from this many letters on. */
const MIN_QUERY = 3

interface JoinChurchPanelProps {
  email: string
  onCheckAgain: () => Promise<boolean>
}

/**
 * Joining a church: find it by name or city (among the churches that have
 * a page), or open the join link it gave; then what to ask its Super
 * Admin, and a check once they did.
 */
export function JoinChurchPanel({ email, onCheckAgain }: JoinChurchPanelProps) {
  const { t } = useTranslation('publicApp')
  const [query, setQuery] = useState('')
  const [picked, setPicked] = useState<FoundChurch | null>(null)
  const [link, setLink] = useState('')
  const [linkInvalid, setLinkInvalid] = useState(false)
  const { debouncedValue: search } = useDebouncedValue(query.trim(), 300)
  const results = useQuery({
    queryKey: ['public-church-search', search],
    queryFn: () => searchPublicChurches(search),
    enabled: search.length >= MIN_QUERY,
  })

  const openLink = (event: React.FormEvent) => {
    event.preventDefault()
    const path = joinPathOf(link, BASE)
    if (!path) return setLinkInvalid(true)
    window.location.assign(path)
  }

  return (
    <div className="space-y-5" data-testid="join-church">
      <div className="space-y-3">
        <Label htmlFor="join-church-search">{t('login.join.findLabel')}</Label>
        <div className="relative">
          <Search
            strokeWidth={1.5}
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-fg-hint"
          />
          <input
            id="join-church-search"
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={t('login.join.findPlaceholder')}
            className="h-11 w-full rounded-[10px] bg-field pl-9 pr-3 text-base text-fg placeholder:text-fg-hint focus:outline-none focus:ring-1 focus:ring-inset focus:ring-focus md:h-9 md:text-sm"
            data-testid="join-church-search"
          />
        </div>
        {search.length >= MIN_QUERY &&
          (results.isLoading ? (
            <div className="h-28 rounded-xl bg-field" aria-busy="true" />
          ) : results.isError ? (
            <ListMessage>{t('login.join.searchFailed')}</ListMessage>
          ) : (
            <ChurchSearchResults
              churches={results.data ?? []}
              selected={picked?.slug ?? null}
              onSelect={setPicked}
            />
          ))}
      </div>

      <JoinInstructions
        email={email}
        church={picked}
        onCheckAgain={onCheckAgain}
      />

      <form
        className="space-y-1.5 border-t border-line pt-5"
        onSubmit={openLink}
      >
        <Label htmlFor="join-church-link">{t('login.join.linkLabel')}</Label>
        <div className="flex gap-2">
          <Input
            id="join-church-link"
            value={link}
            onChange={(event) => {
              setLink(event.target.value)
              setLinkInvalid(false)
            }}
            placeholder={t('login.join.linkPlaceholder')}
            autoCapitalize="none"
            spellCheck={false}
            className="h-11 md:h-9"
            aria-invalid={linkInvalid}
            data-testid="join-church-link"
          />
          <Button
            type="submit"
            variant="secondary"
            className="h-11 shrink-0 md:h-9"
            disabled={!link.trim()}
            data-testid="join-church-link-open"
          >
            {t('login.join.linkOpen')}
          </Button>
        </div>
        <p className="text-xs text-fg-hint">
          {linkInvalid ? t('login.join.linkInvalid') : t('login.join.linkHint')}
        </p>
      </form>
    </div>
  )
}
