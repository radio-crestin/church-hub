import { useMutation, useQueryClient } from '@tanstack/react-query'
import { CheckCircle2 } from 'lucide-react'
import { type FormEvent, useState } from 'react'
import { useTranslation } from 'react-i18next'

import {
  type ChurchProfile,
  ChurchProfileFields,
  type ChurchProfileInput,
  DEFAULT_COUNTRY,
  SlugTakenError,
  saveChurchProfile,
} from '~/features/church-profile'
import { syncStatusQueryKey, useSyncStatus } from '~/features/sync'
import { CHURCH_FORM_ID, CHURCH_SAVE_KEY } from '../constants'

interface ChurchStepProps {
  onSaved: () => void
}

/** What the form starts with: the church as named before, else a blank one in Romania. */
function startingDraft(profile: ChurchProfile | null | undefined) {
  if (!profile) return { name: '', city: '', country: DEFAULT_COUNTRY }
  return { name: profile.name, city: profile.city, country: profile.country }
}

/** Whether the draft says anything the church's profile doesn't already. */
function changed(draft: ChurchProfileInput, profile?: ChurchProfile | null) {
  return (
    !profile ||
    draft.name.trim() !== profile.name ||
    draft.city.trim() !== profile.city ||
    draft.country !== profile.country
  )
}

/**
 * Fourth step, once signed in to Church Hub Cloud: the church's name, city
 * and country, which name it in the cloud and give it its page on the web.
 * A church named before comes filled in; saving it unchanged sends nothing.
 * Its Save is the footer's (ChurchStepSave), which submits this form.
 */
export function ChurchStep({ onSaved }: ChurchStepProps) {
  const { t } = useTranslation(['onboarding', 'settings'])
  const queryClient = useQueryClient()
  const cloud = useSyncStatus().data?.cloud
  const [draft, setDraft] = useState<ChurchProfileInput>(() =>
    startingDraft(cloud?.profile),
  )
  const [missing, setMissing] = useState(false)
  const save = useMutation({
    mutationKey: CHURCH_SAVE_KEY,
    mutationFn: saveChurchProfile,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: syncStatusQueryKey })
      onSaved()
    },
  })
  const complete = Boolean(draft.name.trim() && draft.city.trim())
  const taken = save.error instanceof SlugTakenError

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (save.isPending) return
    setMissing(!complete)
    if (!complete) return
    if (!changed(draft, cloud?.profile)) return onSaved()
    save.mutate({
      name: draft.name.trim(),
      city: draft.city.trim(),
      country: draft.country,
    })
  }

  return (
    <form
      id={CHURCH_FORM_ID}
      className="space-y-5"
      onSubmit={submit}
      noValidate
      data-testid="onboarding-church"
    >
      {cloud?.ownerEmail && (
        <p className="flex items-center gap-1.5 text-xs text-fg-label">
          <CheckCircle2
            aria-hidden="true"
            strokeWidth={1.75}
            className="h-4 w-4 shrink-0 text-ok"
          />
          <span className="min-w-0 break-words">
            {t('church.signedInAs', { email: cloud.ownerEmail })}
          </span>
        </p>
      )}
      <div className="space-y-2">
        <h1 className="text-xl font-semibold text-fg">{t('church.title')}</h1>
        <p className="text-sm text-fg-label">{t('church.description')}</p>
      </div>

      <ChurchProfileFields
        idPrefix="onboarding-church"
        labels={{
          name: t('settings:sections.churchProfile.name'),
          namePlaceholder: t('settings:sections.churchProfile.namePlaceholder'),
          city: t('settings:sections.churchProfile.city'),
          country: t('settings:sections.churchProfile.country'),
        }}
        value={draft}
        onChange={setDraft}
        disabled={save.isPending}
      />

      {save.error && (
        <p role="alert" className="text-sm font-medium text-fg">
          {taken
            ? t('settings:sections.churchProfile.taken')
            : t('settings:sections.churchProfile.failed')}
        </p>
      )}

      {missing && !complete && (
        <p
          role="alert"
          className="text-sm font-medium text-fg"
          data-testid="onboarding-church-missing"
        >
          {t('church.needsName')}
        </p>
      )}
    </form>
  )
}
