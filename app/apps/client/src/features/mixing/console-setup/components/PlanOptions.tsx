import { useTranslation } from 'react-i18next'

import { Input } from '~/ui/input'
import { Label } from '~/ui/label'
import { NativeSelect } from '~/ui/select'
import type { PlanChoices } from '../types'

interface PlanOptionsProps {
  value: PlanChoices
  /** Subgroups and re-patching are X32 only. */
  x32: boolean
  disabled: boolean
  onChange: (value: PlanChoices) => void
}

const check = 'h-4 w-4 accent-[var(--color-primary)]'
const row = 'flex min-h-11 items-center gap-2 text-sm text-fg md:min-h-9'

/** What the next plan may do: re-patch into stage order, subgroups, how far to touch processing, the delay's tempo. */
export function PlanOptions({
  value,
  x32,
  disabled,
  onChange,
}: PlanOptionsProps) {
  const { t } = useTranslation('mixing')
  const set = (patch: Partial<PlanChoices>) => onChange({ ...value, ...patch })
  return (
    <fieldset
      className="grid gap-x-6 gap-y-2 pt-4 sm:grid-cols-2"
      disabled={disabled}
      data-testid="mixing-console-setup-options"
    >
      <legend className="sr-only">{t('consoleSetup.options.title')}</legend>
      {x32 && (
        <label className={row}>
          <input
            type="checkbox"
            className={check}
            checked={value.reorder}
            onChange={(e) => set({ reorder: e.target.checked })}
          />
          {t('consoleSetup.options.reorder')}
        </label>
      )}
      {x32 && (
        <label className={row}>
          <input
            type="checkbox"
            className={check}
            checked={value.subgroups}
            onChange={(e) => set({ subgroups: e.target.checked })}
          />
          {t('consoleSetup.options.subgroups')}
        </label>
      )}
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="console-setup-processing">
          {t('consoleSetup.options.processing')}
        </Label>
        <NativeSelect
          id="console-setup-processing"
          testId="mixing-console-setup-processing"
          value={value.processing}
          options={(['keep', 'fill-empty', 'replace'] as const).map((p) => ({
            value: p,
            label: t(`consoleSetup.processing.${p}`),
          }))}
          onChange={(processing) =>
            set({ processing: processing as PlanChoices['processing'] })
          }
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="console-setup-tempo">
          {t('consoleSetup.options.tempo')}
        </Label>
        <Input
          id="console-setup-tempo"
          className="max-md:h-11"
          type="number"
          inputMode="numeric"
          min={40}
          max={240}
          placeholder="80"
          value={value.tempoBpm ?? ''}
          onChange={(e) =>
            set({
              tempoBpm: e.target.value === '' ? null : Number(e.target.value),
            })
          }
        />
      </div>
    </fieldset>
  )
}
