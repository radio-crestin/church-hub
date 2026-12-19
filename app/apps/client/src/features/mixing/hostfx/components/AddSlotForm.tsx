import { useTranslation } from 'react-i18next'

import { Checkbox } from '~/ui/checkbox'
import { Input } from '~/ui/input'
import { NativeSelect } from '~/ui/select'
import { SegmentedTabs } from '../../agents/components/SegmentedTabs'
import { MIXER_LIMITS, NAME_LIMIT } from '../constants'
import type { HostFxKind, MixerFamily } from '../types'
import { range } from '../utils/range'
import type { SlotForm } from '../utils/slotForm'

interface AddSlotFormProps {
  form: SlotForm
  family: MixerFamily
  onChange: (patch: Partial<SlotForm>) => void
}

const KINDS: readonly HostFxKind[] = ['send', 'insert']

const label = 'mb-1 block text-sm text-fg-label'

/** What a new slot takes from the console and where it comes back, and its name. */
export function AddSlotForm({ form, family, onChange }: AddSlotFormProps) {
  const { t } = useTranslation('mixing')
  const limits = MIXER_LIMITS[family]
  const channel = (n: number) => ({
    value: String(n),
    label: t('hostFx.route.channel', { n }),
  })
  const sources = [
    ...range(limits.buses).map((n) => ({
      value: `bus:${n}`,
      label: t('hostFx.route.bus', { n }),
    })),
    ...range(limits.fxSends).map((n) => ({
      value: `fx:${n}`,
      label: t('hostFx.route.fxSend', { n }),
    })),
  ]
  const returns = [
    ...(limits.aux ? [{ value: 'aux', label: t('hostFx.route.aux') }] : []),
    ...range(limits.fxSends).map((n) => ({
      value: `fxreturn:${n}`,
      label: t('hostFx.route.fxReturn', { n }),
    })),
    ...range(limits.channels).map(channel),
  ]
  const returnChannel = Number(form.returnTo)
  const name = form.name.trim()

  return (
    <div className="space-y-4">
      <div className="space-y-1.5">
        <SegmentedTabs
          label={t('hostFx.add.kind')}
          options={KINDS}
          value={form.kind}
          onChange={(kind) => onChange({ kind })}
          optionLabel={(kind) => t(`hostFx.kind.${kind}`)}
          testId="hostfx-add-kind"
        />
        <p className="text-xs text-fg-hint">
          {t(`hostFx.add.kindHelp.${form.kind}`)}
        </p>
      </div>
      {form.kind === 'send' ? (
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="hostfx-add-source" className={label}>
              {t('hostFx.add.source')}
            </label>
            <NativeSelect
              id="hostfx-add-source"
              value={form.source}
              options={sources}
              onChange={(source) => onChange({ source })}
              testId="hostfx-add-source"
            />
          </div>
          <div>
            <label htmlFor="hostfx-add-return" className={label}>
              {t('hostFx.add.returnTo')}
            </label>
            <NativeSelect
              id="hostfx-add-return"
              value={form.returnTo}
              options={returns}
              onChange={(returnTo) => onChange({ returnTo })}
              testId="hostfx-add-return"
            />
          </div>
          {Number.isInteger(returnChannel) && returnChannel > 0 && (
            <Checkbox
              className="min-h-11 sm:col-span-2 sm:min-h-0"
              checked={form.stereo && returnChannel < limits.channels}
              disabled={returnChannel >= limits.channels}
              onCheckedChange={(stereo) => onChange({ stereo })}
              label={t('hostFx.add.stereo', {
                from: returnChannel,
                to: returnChannel + 1,
              })}
            />
          )}
        </div>
      ) : (
        <div>
          <label htmlFor="hostfx-add-channel" className={label}>
            {t('hostFx.add.channel')}
          </label>
          <NativeSelect
            id="hostfx-add-channel"
            value={String(form.channel)}
            options={range(limits.channels).map(channel)}
            onChange={(value) => onChange({ channel: Number(value) })}
            testId="hostfx-add-channel"
          />
        </div>
      )}
      <div>
        <label htmlFor="hostfx-add-name" className={label}>
          {t('hostFx.add.name')}
        </label>
        <Input
          id="hostfx-add-name"
          value={form.name}
          maxLength={40}
          placeholder={t(`hostFx.add.namePlaceholder.${form.kind}`)}
          onChange={(event) => onChange({ name: event.target.value })}
          data-testid="hostfx-add-name"
          className="max-md:h-11"
        />
        <p className="mt-1 text-xs text-fg-hint">
          {name.length > NAME_LIMIT
            ? t('hostFx.add.nameShort', {
                name: name.slice(0, NAME_LIMIT).trim(),
              })
            : t('hostFx.add.nameHelp')}
        </p>
      </div>
    </div>
  )
}
