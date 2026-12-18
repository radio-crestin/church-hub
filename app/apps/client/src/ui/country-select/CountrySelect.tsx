import { useCountryOptions } from './useCountryOptions'
import { Select } from '../select'

interface CountrySelectProps {
  /** ISO 3166-1 alpha-2 ("RO"). */
  value: string
  onChange: (country: string) => void
  /** Codes listed first, before the rest by name. */
  pinned?: readonly string[]
  /** The trigger's id, for a `<label htmlFor>`. */
  id?: string
  disabled?: boolean
  /** Roots the test ids, as Select's. */
  testId?: string
}

/**
 * Picks a country: every one, named in the app's language with its code as
 * a quiet hint. Typing filters it (by name or code), from the closed field
 * too, and the keyboard moves through it as through any Select.
 */
export function CountrySelect({
  value,
  onChange,
  pinned,
  id,
  disabled,
  testId,
}: CountrySelectProps) {
  return (
    <Select
      id={id}
      value={value}
      options={useCountryOptions(pinned)}
      onChange={onChange}
      searchable
      disabled={disabled}
      testId={testId}
    />
  )
}
