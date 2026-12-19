import { useId, useState } from 'react'

import { Slider } from '~/ui/slider'
import type { NumberInputUi, UiAnswer } from '../types'
import { numberAnswer } from '../utils/numberAnswer'
import { stepDecimals } from '../utils/stepDecimals'

interface NumberInputProps {
  ui: NumberInputUi
  disabled: boolean
  onAnswer: (answer: UiAnswer) => void
}

/** A number the agent asks for: a slider and a box, kept within its range and step; the answer is the value with its unit. */
export function NumberInput({ ui, disabled, onAnswer }: NumberInputProps) {
  const id = useId()
  const [value, setValue] = useState(ui.value ?? (ui.min + ui.max) / 2)
  const [typed, setTyped] = useState<string | null>(null)
  const decimals = stepDecimals(ui.step)

  const set = (next: number) => {
    const snapped = ui.min + Math.round((next - ui.min) / ui.step) * ui.step
    const clamped = Number(
      Math.min(ui.max, Math.max(ui.min, snapped)).toFixed(decimals),
    )
    setValue(clamped)
    onAnswer(numberAnswer(ui, clamped))
  }

  return (
    <div data-testid="question-ui-number" className="flex flex-col gap-2">
      <label htmlFor={id} className="text-sm text-fg-label">
        {ui.label}
      </label>
      <div className="flex items-center gap-3">
        {ui.slider && (
          <Slider
            value={[value]}
            min={ui.min}
            max={ui.max}
            step={ui.step}
            disabled={disabled}
            showValue={false}
            label={ui.label}
            ariaValueText={numberAnswer(ui, value)}
            testId="question-ui-number-slider"
            onValueChange={([next]) => next !== undefined && set(next)}
            className="flex-1"
          />
        )}
        <span className="flex items-center gap-1.5">
          <input
            id={id}
            type="number"
            inputMode="decimal"
            min={ui.min}
            max={ui.max}
            step={ui.step}
            disabled={disabled}
            value={typed ?? value}
            onChange={(event) => setTyped(event.target.value)}
            onBlur={() => {
              const next = Number(typed)
              if (typed !== null && typed.trim() && Number.isFinite(next)) {
                set(next)
              }
              setTyped(null)
            }}
            data-testid="question-ui-number-box"
            className="h-11 w-24 rounded-lg bg-field px-3 text-right text-sm tabular-nums text-fg focus:outline-none focus-visible:ring-1 focus-visible:ring-focus disabled:opacity-60 md:h-9"
          />
          {ui.unit && <span className="text-sm text-fg-hint">{ui.unit}</span>}
        </span>
      </div>
    </div>
  )
}
