import { Loader2 } from 'lucide-react'
import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button/Button'
import { Checkbox } from '~/ui/checkbox'
import { NativeSelect } from '~/ui/select'
import { useScreenOptions } from '../hooks/useScreenOptions'

/** How long a new link works, in hours; 'never': until revoked. */
const EXPIRY_CHOICES = ['never', '3', '24', '168'] as const
type ExpiryChoice = (typeof EXPIRY_CHOICES)[number]

export interface NewLinkSettings {
  expiresInHours: number | null
  followHidden: boolean
}

interface NewLinkFormProps {
  screenId: number
  onScreenChange: (screenId: number) => void
  creating: boolean
  onCreate: (settings: NewLinkSettings) => void
}

/** Which screen to share, for how long, and whether it blanks when hidden. */
export function NewLinkForm({
  screenId,
  onScreenChange,
  creating,
  onCreate,
}: NewLinkFormProps) {
  const { t } = useTranslation('settings')
  const screenFieldId = useId()
  const expiryId = useId()
  const screenOptions = useScreenOptions()
  const [expiry, setExpiry] = useState<ExpiryChoice>('never')
  const [followHidden, setFollowHidden] = useState(true)

  const create = () =>
    onCreate({
      expiresInHours: expiry === 'never' ? null : Number(expiry),
      followHidden,
    })

  return (
    <div className="flex flex-col gap-3">
      <div className="grid gap-3 sm:grid-cols-[1fr_11rem]">
        {screenOptions.length > 1 && (
          <div className="flex flex-col gap-1.5">
            <label htmlFor={screenFieldId} className="text-xs text-fg-label">
              {t('sections.screens.share.screen')}
            </label>
            <NativeSelect
              id={screenFieldId}
              value={String(screenId)}
              testId="share-screen-choice"
              options={screenOptions}
              onChange={(value) => onScreenChange(Number(value))}
            />
          </div>
        )}
        <div className="flex flex-col gap-1.5">
          <label htmlFor={expiryId} className="text-xs text-fg-label">
            {t('sections.screens.share.expiry')}
          </label>
          <NativeSelect
            id={expiryId}
            value={expiry}
            testId="share-screen-expiry"
            options={EXPIRY_CHOICES.map((value) => ({
              value,
              label: t(`sections.screens.share.expiryChoice.${value}`),
            }))}
            onChange={setExpiry}
          />
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Checkbox
          checked={followHidden}
          onCheckedChange={setFollowHidden}
          label={t('sections.screens.share.followHidden')}
        />
        <Button
          onClick={create}
          disabled={creating}
          data-testid="share-screen-create"
          className="w-full sm:w-auto"
        >
          {creating && (
            <Loader2 size={16} strokeWidth={1.5} className="animate-spin" />
          )}
          {t('sections.screens.share.create')}
        </Button>
      </div>
    </div>
  )
}
