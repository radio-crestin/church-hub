import { Plus, X } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import type { MixTarget, MixValue } from '~/features/mixing/types'
import { mixTargetKey } from '~/features/mixing/utils/mixValueKey'
import { Button, HeaderIconButton } from '~/ui/button'
import { PickTarget } from './PickTarget'
import { PickValue } from './PickValue'
import { type Pick, PICKS } from './picks'
import type { EditedMixer } from '../../../hooks/useEditedMixer'
import { Tile } from '../Tile'

interface SettingPickerProps {
  mixer: EditedMixer
  onAdd: (value: MixValue) => void
}

/** "Another setting": any setting of the mixer, found by what it is for: what the band hears, an effect, the tone. */
export function SettingPicker({ mixer, onAdd }: SettingPickerProps) {
  const { t } = useTranslation('automations')
  const [open, setOpen] = useState(false)
  const [pick, setPick] = useState<Pick | null>(null)
  const [target, setTarget] = useState<MixTarget | null>(null)

  const choose = (next: Pick | null) => {
    setPick(next)
    setTarget(null)
  }

  if (!open) {
    return (
      <Button
        variant="secondary"
        size="sm"
        onClick={() => setOpen(true)}
        className="self-start"
        data-testid="automation-another"
      >
        <Plus aria-hidden strokeWidth={1.5} className="h-4 w-4" />
        {t('editor.do.another')}
      </Button>
    )
  }

  const picks = PICKS.filter(({ id }) => id !== 'effects' || mixer.namesEffects)
  return (
    <section
      aria-label={t('editor.picker.title')}
      data-testid="automation-picker"
      className="flex flex-col gap-3 border-t border-line pt-3"
    >
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm text-fg-label">{t('editor.picker.title')}</h3>
        <HeaderIconButton
          label={t('editor.picker.close')}
          onClick={() => {
            setOpen(false)
            choose(null)
          }}
        >
          <X aria-hidden strokeWidth={1.5} className="h-4 w-4" />
        </HeaderIconButton>
      </div>
      <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
        {picks.map((one) => (
          <Tile
            key={one.id}
            icon={one.icon}
            label={t(`editor.picker.${one.id}`)}
            hint={t(`editor.picker.${one.id}Hint`)}
            chosen={pick?.id === one.id}
            onClick={() => choose(pick?.id === one.id ? null : one)}
            className={pick && pick.id !== one.id ? 'max-md:hidden' : ''}
            testId={`automation-pick-${one.id}`}
          />
        ))}
      </div>
      {pick && (
        <div className="flex max-w-md flex-col gap-3">
          <PickTarget
            key={pick.id}
            pick={pick}
            strips={mixer.strips}
            onChange={setTarget}
          />
          {target && (
            <PickValue
              key={mixTargetKey(target)}
              pick={pick}
              target={target}
              onAdd={(value) => {
                onAdd(value)
                choose(null)
                setOpen(false)
              }}
            />
          )}
        </div>
      )}
    </section>
  )
}
