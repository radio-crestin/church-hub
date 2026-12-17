import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Copy, ExternalLink, Globe, Loader2, LogIn } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { OwnerSignInButtons, useOwnerProviderChoice } from '~/features/sync'
import { Button } from '~/ui/button'
import type { SignInProvider } from '~/ui/sign-in'
import { useToast } from '~/ui/toast'
import { ChurchProfileFields } from './ChurchProfileFields'
import {
  type ChurchProfile,
  type ChurchProfileInput,
  SlugTakenError,
  saveChurchProfile,
} from '../service/churchProfile'
import { DEFAULT_COUNTRY } from '../service/defaultCountry'

interface ChurchProfileCardProps {
  profile: ChurchProfile | null
  /** The owner is signed in on this PC: the profile saves at once. */
  ownerSignedIn: boolean
  /** Signs the owner in with `provider`; with a profile, the church is named once signed in. */
  signIn: (provider: SignInProvider, profile?: ChurchProfileInput) => void
  signingIn: boolean
  /** Refreshes the sync status once the profile changed. */
  statusQueryKey: readonly unknown[]
}

const EMPTY: ChurchProfileInput = {
  name: '',
  city: '',
  country: DEFAULT_COUNTRY,
}

/** The host the church's page is on, from its full address. */
function hostOf(pageUrl: string, slug: string): string {
  return pageUrl.slice(0, -slug.length - 1).replace(/^https?:\/\//, '')
}

/**
 * The church's name, city, country and its page on the web
 * (`<web app>/<slug>`). Not named yet: asks for them, once and without
 * blocking anything else. Named: shows the page's address, to copy or
 * open, and lets the signed-in owner change any of it. Signed out, editing
 * or saving signs the owner in first: with the only provider, else with
 * the one chosen from their buttons, shown under the card's own.
 */
export function ChurchProfileCard({
  profile,
  ownerSignedIn,
  signIn,
  signingIn,
  statusQueryKey,
}: ChurchProfileCardProps) {
  const { t } = useTranslation('settings')
  const { showToast } = useToast()
  const queryClient = useQueryClient()
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState<ChurchProfileInput>(profile ?? EMPTY)
  const signInChoice = useOwnerProviderChoice()
  const choices = signInChoice.choosing && (
    <div className="mt-3">
      <OwnerSignInButtons
        onSignIn={signInChoice.choose}
        waiting={false}
        testId="church-profile-sign-in"
      />
    </div>
  )
  const save = useMutation({
    mutationFn: saveChurchProfile,
    onSuccess: () => {
      setEditing(false)
      queryClient.invalidateQueries({ queryKey: statusQueryKey })
    },
  })
  const complete = Boolean(draft.name.trim() && draft.city.trim())
  const taken = save.error instanceof SlugTakenError ? save.error : null

  const submit = () => {
    if (!ownerSignedIn) {
      return signInChoice.start((provider) => signIn(provider, draft))
    }
    save.mutate(draft)
  }

  const copy = async (url: string) => {
    await navigator.clipboard.writeText(url)
    showToast(t('sections.churchProfile.copied'), 'success')
  }

  if (profile && !editing) {
    return (
      <div
        className="rounded-xl border border-line p-4"
        data-testid="church-profile"
      >
        <div className="flex items-start gap-3">
          <Globe
            strokeWidth={1.5}
            className="mt-0.5 h-5 w-5 flex-shrink-0 text-fg-label"
          />
          <div className="min-w-0 flex-1">
            <h4 className="text-sm font-medium text-fg">{profile.name}</h4>
            <p className="mt-0.5 text-xs text-fg-hint">{profile.city}</p>
            <a
              href={profile.pageUrl}
              target="_blank"
              rel="noreferrer"
              className="mt-2 block break-all text-sm text-fg underline decoration-line underline-offset-2 hover:decoration-fg"
              data-testid="church-page-url"
            >
              {profile.pageUrl}
            </a>
            <div className="mt-3 flex flex-wrap gap-2">
              <Button
                size="sm"
                variant="secondary"
                className="max-md:min-h-11"
                onClick={() => copy(profile.pageUrl)}
              >
                <Copy strokeWidth={1.5} className="h-4 w-4" />
                {t('sections.churchProfile.copy')}
              </Button>
              <Button
                size="sm"
                variant="secondary"
                className="max-md:min-h-11"
                onClick={() =>
                  window.open(profile.pageUrl, '_blank', 'noopener')
                }
              >
                <ExternalLink strokeWidth={1.5} className="h-4 w-4" />
                {t('sections.churchProfile.open')}
              </Button>
              <Button
                size="sm"
                variant="ghost"
                className="max-md:min-h-11"
                disabled={signingIn}
                onClick={() => {
                  if (!ownerSignedIn) {
                    return signInChoice.start((provider) => signIn(provider))
                  }
                  setDraft({ ...profile })
                  setEditing(true)
                }}
                data-testid="church-profile-edit"
              >
                {ownerSignedIn
                  ? t('sections.churchProfile.edit')
                  : t('sections.churchProfile.signInToEdit')}
              </Button>
            </div>
            {choices}
          </div>
        </div>
      </div>
    )
  }

  return (
    <div
      className="rounded-xl border border-line p-4"
      data-testid="church-profile-form"
    >
      <h4 className="text-sm font-medium text-fg">
        {profile
          ? t('sections.churchProfile.editTitle')
          : t('sections.churchProfile.promptTitle')}
      </h4>
      <p className="mt-0.5 mb-3 text-xs text-fg-hint">
        {t('sections.churchProfile.description')}
      </p>
      <ChurchProfileFields
        idPrefix="church-profile"
        labels={{
          name: t('sections.churchProfile.name'),
          namePlaceholder: t('sections.churchProfile.namePlaceholder'),
          city: t('sections.churchProfile.city'),
          country: t('sections.churchProfile.country'),
          address: t('sections.churchProfile.address'),
          addressHint: t('sections.churchProfile.addressHint'),
        }}
        value={draft}
        onChange={setDraft}
        slugHost={profile ? hostOf(profile.pageUrl, profile.slug) : undefined}
        disabled={save.isPending || signingIn}
      />
      {taken && (
        <p
          role="alert"
          className="mt-2 text-xs font-medium text-fg"
          data-testid="church-profile-taken"
        >
          {t('sections.churchProfile.taken')}{' '}
          {taken.suggestion && (
            <button
              type="button"
              className="text-fg underline underline-offset-2"
              onClick={() =>
                setDraft({ ...draft, slug: taken.suggestion ?? undefined })
              }
            >
              {t('sections.churchProfile.useSuggestion', {
                slug: taken.suggestion,
              })}
            </button>
          )}
        </p>
      )}
      {save.error && !taken && (
        <p role="alert" className="mt-2 text-xs font-medium text-fg">
          {t('sections.churchProfile.failed')}
        </p>
      )}
      <div className="mt-3 flex flex-col gap-2 sm:flex-row">
        <Button
          size="sm"
          className="max-md:min-h-11"
          disabled={!complete || save.isPending || signingIn}
          onClick={submit}
          data-testid="church-profile-save"
        >
          {(save.isPending || signingIn) && (
            <Loader2 className="h-4 w-4 animate-spin" />
          )}
          {!ownerSignedIn && !save.isPending && !signingIn && (
            <LogIn strokeWidth={1.5} className="h-4 w-4" />
          )}
          {ownerSignedIn
            ? t('sections.churchProfile.save')
            : t('sections.churchProfile.signInToSave')}
        </Button>
        {profile && (
          <Button
            size="sm"
            variant="ghost"
            className="max-md:min-h-11"
            onClick={() => setEditing(false)}
          >
            {t('sections.churchProfile.cancel')}
          </Button>
        )}
      </div>
      {choices}
    </div>
  )
}
