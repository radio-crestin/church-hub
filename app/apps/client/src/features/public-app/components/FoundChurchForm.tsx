import { Loader2 } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

// Not the feature's index, whose card pulls in the app's shortcuts.
import { ChurchProfileFields } from '~/features/church-profile/components/ChurchProfileFields'
import type { ChurchProfileInput } from '~/features/church-profile/service/churchProfile'
import { DEFAULT_COUNTRY } from '~/features/church-profile/service/countryCodes'
import { Button } from '~/ui/button/Button'
import { Input } from '~/ui/input'
import { Label } from '~/ui/label'
import { foundWebChurch } from '../service/foundWebChurch'

/** Why founding failed, as the backend's code names it. */
const FAILURES: Record<string, string> = {
  rate_limited: 'login.found.rateLimited',
  too_many_churches: 'login.found.tooMany',
}

/**
 * Starts a church on the web: its name, city and country (its page
 * address comes from them) and the founder's name. The church then runs
 * in this browser, with the founder as its super admin, until a PC signed
 * in with the same Google account takes it over.
 */
export function FoundChurchForm() {
  const { t } = useTranslation('publicApp')
  const [church, setChurch] = useState<ChurchProfileInput>({
    name: '',
    city: '',
    country: DEFAULT_COUNTRY,
  })
  const [userName, setUserName] = useState('')
  const [state, setState] = useState<'idle' | 'busy' | string>('idle')
  const complete = Boolean(
    church.name.trim() && church.city.trim() && userName.trim(),
  )

  const submit = (event: React.FormEvent) => {
    event.preventDefault()
    if (!complete) return
    setState('busy')
    foundWebChurch({ ...church, userName: userName.trim() }).catch(
      (error: Error) =>
        setState(FAILURES[error.message] ?? 'login.found.failed'),
    )
  }
  const busy = state === 'busy'

  return (
    <form className="space-y-4" onSubmit={submit} data-testid="found-church">
      <ChurchProfileFields
        idPrefix="found-church"
        labels={{
          name: t('login.found.name'),
          namePlaceholder: t('login.found.namePlaceholder'),
          city: t('login.found.city'),
          country: t('login.found.country'),
        }}
        value={church}
        onChange={setChurch}
        disabled={busy}
      />
      <div className="space-y-1.5">
        <Label htmlFor="found-church-user">{t('login.found.userName')}</Label>
        <Input
          id="found-church-user"
          value={userName}
          maxLength={80}
          autoComplete="name"
          disabled={busy}
          onChange={(event) => setUserName(event.target.value)}
          data-testid="found-church-user"
        />
        <p className="text-xs text-fg-hint">{t('login.found.userHint')}</p>
      </div>
      <p className="text-sm text-fg-label">{t('login.found.later')}</p>
      {state !== 'idle' && !busy && (
        <p role="alert" className="text-sm font-medium text-fg">
          {t(state)}
        </p>
      )}
      <Button
        type="submit"
        size="lg"
        className="w-full"
        disabled={!complete || busy}
        data-testid="found-church-submit"
      >
        {busy && <Loader2 strokeWidth={1.5} className="h-4 w-4 animate-spin" />}
        {t('login.found.submit')}
      </Button>
    </form>
  )
}
