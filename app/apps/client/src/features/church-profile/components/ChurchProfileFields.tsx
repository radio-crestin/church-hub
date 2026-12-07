import { useTranslation } from 'react-i18next'

import { Input } from '~/ui/input'
import { Label } from '~/ui/label'
import { NativeSelect } from '~/ui/select'
import { useCountryOptions } from '../hooks/useCountryOptions'
import type { ChurchProfileInput } from '../service/churchProfile'

interface ChurchProfileFieldsProps {
  value: ChurchProfileInput
  onChange: (next: ChurchProfileInput) => void
  /** Prefixes the fields' ids, so two forms on a page stay apart. */
  idPrefix: string
  /** The page address's host, shown before the slug field; no slug field without it. */
  slugHost?: string
  disabled?: boolean
}

/** The church's name, city and country (and its page address, when editing). */
export function ChurchProfileFields({
  value,
  onChange,
  idPrefix,
  slugHost,
  disabled,
}: ChurchProfileFieldsProps) {
  const { t } = useTranslation('settings')
  const countries = useCountryOptions()
  const set = (patch: Partial<ChurchProfileInput>) =>
    onChange({ ...value, ...patch })

  return (
    <fieldset className="space-y-3" disabled={disabled}>
      <div className="space-y-1.5">
        <Label htmlFor={`${idPrefix}-name`}>
          {t('sections.churchProfile.name')}
        </Label>
        <Input
          id={`${idPrefix}-name`}
          value={value.name}
          maxLength={120}
          autoComplete="organization"
          placeholder={t('sections.churchProfile.namePlaceholder')}
          onChange={(event) => set({ name: event.target.value })}
          data-testid="church-profile-name"
        />
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor={`${idPrefix}-city`}>
            {t('sections.churchProfile.city')}
          </Label>
          <Input
            id={`${idPrefix}-city`}
            value={value.city}
            maxLength={80}
            autoComplete="address-level2"
            onChange={(event) => set({ city: event.target.value })}
            data-testid="church-profile-city"
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor={`${idPrefix}-country`}>
            {t('sections.churchProfile.country')}
          </Label>
          <NativeSelect
            id={`${idPrefix}-country`}
            value={value.country}
            options={countries}
            onChange={(country) => set({ country })}
            testId="church-profile-country"
          />
        </div>
      </div>
      {slugHost !== undefined && (
        <div className="space-y-1.5">
          <Label htmlFor={`${idPrefix}-slug`}>
            {t('sections.churchProfile.address')}
          </Label>
          <div className="flex items-center gap-1 rounded-[10px] bg-field pl-3 focus-within:ring-1 focus-within:ring-inset focus-within:ring-focus">
            <span className="shrink-0 text-base text-fg-hint md:text-sm">
              {slugHost}/
            </span>
            <input
              id={`${idPrefix}-slug`}
              value={value.slug ?? ''}
              maxLength={60}
              autoCapitalize="none"
              spellCheck={false}
              onChange={(event) =>
                set({ slug: event.target.value.toLowerCase() })
              }
              className="h-9 min-w-0 flex-1 bg-transparent pr-3 text-base text-fg focus:outline-none md:text-sm"
              data-testid="church-profile-slug"
            />
          </div>
          <p className="text-xs text-fg-hint">
            {t('sections.churchProfile.addressHint')}
          </p>
        </div>
      )}
    </fieldset>
  )
}
