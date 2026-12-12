import { Loader2 } from 'lucide-react'
import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button/Button'
import { Checkbox } from '~/ui/checkbox'
import { NativeSelect } from '~/ui/select'
import { ScreenChoice } from './ScreenChoice'

/** How long a new link works, in hours; 'never': until deleted. */
const EXPIRY_CHOICES = ['never', '3', '24', '168'] as const
type ExpiryChoice = (typeof EXPIRY_CHOICES)[number]

export interface ScreenLinkSettings {
  expiresInHours: number | null
  followHidden: boolean
}

interface ScreenLinkFormProps {
  screenId: number | null
  onScreenChange: (screenId: number) => void
  creating: boolean
  onCreate: (settings: ScreenLinkSettings) => void
}

/** The screen to share, picked by its picture, for how long, and whether it blanks when hidden. */
export function ScreenLinkForm({
  screenId,
  onScreenChange,
  creating,
  onCreate,
}: ScreenLinkFormProps) {
  const { t } = useTranslation('settings')
  const screensLabelId = useId()
  const expiryId = useId()
  const [expiry, setExpiry] = useState<ExpiryChoice>('never')
  const [followHidden, setFollowHidden] = useState(true)

  const create = () =>
    onCreate({
      expiresInHours: expiry === 'never' ? null : Number(expiry),
      followHidden,
    })

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1.5">
        <span id={screensLabelId} className="text-xs text-fg-label">
          {t('sections.screens.share.screen')}
        </span>
        <ScreenChoice
          screenId={screenId}
          onChange={onScreenChange}
          labelledBy={screensLabelId}
        />
      </div>
      <div className="flex flex-col gap-3 border-t border-line pt-4">
        <div className="flex items-center justify-between gap-3">
          <label htmlFor={expiryId} className="text-sm text-fg-body">
            {t('sections.screens.share.expiry')}
          </label>
          <div className="w-40 shrink-0">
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
        <Checkbox
          checked={followHidden}
          onCheckedChange={setFollowHidden}
          label={t('sections.screens.share.followHidden')}
        />
      </div>
      <Button
        onClick={create}
        disabled={creating || screenId === null}
        data-testid="share-screen-create"
        className="w-full"
      >
        {creating && (
          <Loader2 size={16} strokeWidth={1.5} className="animate-spin" />
        )}
        {t('sections.screens.share.create')}
      </Button>
    </div>
  )
}
