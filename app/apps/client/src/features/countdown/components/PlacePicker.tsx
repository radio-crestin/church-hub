import { useTranslation } from 'react-i18next'

import { COUNTDOWN_PLACES, type CountdownPlace } from '../types'

interface PlacePickerProps {
  value: CountdownPlace
  onChange: (place: CountdownPlace) => void
}

/** Where on the screen a countdown stands: a small screen in nine parts. */
export function PlacePicker({ value, onChange }: PlacePickerProps) {
  const { t } = useTranslation('countdown')
  return (
    <div
      role="radiogroup"
      aria-label={t('place.label')}
      data-testid="countdown-place"
      className="grid w-36 grid-cols-3 gap-1"
    >
      {COUNTDOWN_PLACES.map((place) => (
        <button
          key={place}
          type="button"
          role="radio"
          aria-checked={place === value}
          aria-label={t(`place.${place}`)}
          data-tooltip={t(`place.${place}`)}
          data-place={place}
          onClick={() => onChange(place)}
          className={`h-7 rounded max-md:h-9 ${
            place === value ? 'bg-primary' : 'bg-field hover:bg-hover'
          }`}
        />
      ))}
    </div>
  )
}
