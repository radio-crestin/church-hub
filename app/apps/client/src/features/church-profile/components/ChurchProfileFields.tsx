import { CountrySelect } from '~/ui/country-select'
import { Input } from '~/ui/input'
import { Label } from '~/ui/label'
import type { ChurchProfileInput } from '../service/churchProfile'
import { DEFAULT_COUNTRY } from '../service/defaultCountry'

const PINNED_COUNTRIES = [DEFAULT_COUNTRY]

/** The fields' labels, in the namespace of the form they're in. */
export interface ChurchProfileLabels {
  name: string
  namePlaceholder: string
  city: string
  country: string
  /** The page address field's (when it is shown). */
  address?: string
  addressHint?: string
}

interface ChurchProfileFieldsProps {
  value: ChurchProfileInput
  labels: ChurchProfileLabels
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
  labels,
  onChange,
  idPrefix,
  slugHost,
  disabled,
}: ChurchProfileFieldsProps) {
  const set = (patch: Partial<ChurchProfileInput>) =>
    onChange({ ...value, ...patch })

  return (
    <fieldset className="space-y-3" disabled={disabled}>
      <div className="space-y-1.5">
        <Label htmlFor={`${idPrefix}-name`}>{labels.name}</Label>
        <Input
          id={`${idPrefix}-name`}
          value={value.name}
          maxLength={120}
          autoComplete="organization"
          placeholder={labels.namePlaceholder}
          onChange={(event) => set({ name: event.target.value })}
          data-testid="church-profile-name"
        />
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor={`${idPrefix}-city`}>{labels.city}</Label>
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
          <Label htmlFor={`${idPrefix}-country`}>{labels.country}</Label>
          <CountrySelect
            id={`${idPrefix}-country`}
            value={value.country}
            pinned={PINNED_COUNTRIES}
            onChange={(country) => set({ country })}
            testId="church-profile-country"
          />
        </div>
      </div>
      {slugHost !== undefined && (
        <div className="space-y-1.5">
          <Label htmlFor={`${idPrefix}-slug`}>{labels.address}</Label>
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
          <p className="text-xs text-fg-hint">{labels.addressHint}</p>
        </div>
      )}
    </fieldset>
  )
}
