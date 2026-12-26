import { Palette } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'

import { UNDERLINE_COLORS } from '../utils/underlineColors'

/** A row of colours to underline the selected words with, and one's own. */
export function UnderlineColorRow({
  onPick,
}: {
  onPick: (color: string) => void
}) {
  const { t } = useTranslation('presentation')
  const customRef = useRef<HTMLInputElement>(null)

  // React's onChange fires at every move in the system's colour picker; the
  // DOM's own change event fires once, with the colour chosen.
  useEffect(() => {
    const input = customRef.current
    if (!input) return
    const pick = () => onPick(input.value)
    input.addEventListener('change', pick)
    return () => input.removeEventListener('change', pick)
  }, [onPick])

  const target =
    'relative flex size-7 max-md:size-11 items-center justify-center rounded-md hover:bg-hover focus-within:ring-1 focus-within:ring-inset focus-within:ring-focus'

  return (
    <div className="flex items-center px-2 pb-1">
      {UNDERLINE_COLORS.map(({ name, color }) => {
        const label = t('textStyle.underlineWith', {
          color: t(`textStyle.colors.${name}`),
        })
        return (
          <button
            key={name}
            type="button"
            aria-label={label}
            onClick={() => onPick(color)}
            className={target}
          >
            <span
              className="size-4 rounded-full ring-1 ring-inset ring-line-strong"
              style={{ backgroundColor: color }}
            />
          </button>
        )
      })}
      <label
        className={target}
        data-tooltip={t('textStyle.underlineCustomColor')}
      >
        <Palette size={16} strokeWidth={1.75} className="text-fg-label" />
        <input
          ref={customRef}
          type="color"
          defaultValue={UNDERLINE_COLORS[0].color}
          aria-label={t('textStyle.underlineCustomColor')}
          className="absolute inset-0 cursor-pointer opacity-0"
        />
      </label>
    </div>
  )
}
