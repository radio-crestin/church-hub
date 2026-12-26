import {
  Cable,
  ChevronDown,
  type LucideIcon,
  Mic,
  SlidersHorizontal,
  Usb,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { InputChannels } from './InputChannels'
import { LevelBar } from '../../../meters/components/LevelBar'
import type { MixerInput } from '../types'
import { inputKey } from '../utils/inputKey'

const ICONS: Record<MixerInput['kind'], LucideIcon> = {
  console: SlidersHorizontal,
  microphone: Mic,
  line: Cable,
  card: Usb,
}

interface InputRowProps {
  input: MixerInput
  /** Its inputs chosen now, by number. */
  chosen: number[]
  /** Its inputs the mixer has already. */
  taken: number[]
  onChange: (chosen: number[]) => void
}

/**
 * A sound input to choose for a virtual mixer: a tick takes all of it, its bar moves with its sound; a card or a
 * console opens to choose which of its inputs.
 */
export function InputRow({ input, chosen, taken, onChange }: InputRowProps) {
  const { t } = useTranslation('mixing')
  const [isOpen, setIsOpen] = useState(false)
  const tick = useRef<HTMLInputElement>(null)
  const key = inputKey(input)
  const Icon = ICONS[input.kind]
  const free = input.channels.filter(({ source }) => !taken.includes(source))
  const isAll = chosen.length === free.length
  const count = input.channels.length
  const canOpen = count > 1 && input.kind !== 'line'

  useEffect(() => {
    if (tick.current) tick.current.indeterminate = chosen.length > 0 && !isAll
  }, [chosen.length, isAll])

  const detail =
    free.length === 0
      ? t('virtual.inputs.taken')
      : input.failed
        ? t('virtual.inputs.failed')
        : chosen.length > 0 && !isAll
          ? t('virtual.inputs.some', { chosen: chosen.length, count })
          : input.kind === 'console'
            ? t('virtual.inputs.console', { count })
            : input.kind === 'line'
              ? t('virtual.inputs.leftRight')
              : t('virtual.inputs.count', { count })

  return (
    <li
      className="border-line not-last:border-b"
      data-testid={`virtual-input-${key}`}
    >
      <div className="flex min-h-14 items-center">
        <label
          className={`flex min-w-0 flex-1 items-center gap-3 py-2 pl-3 ${free.length === 0 ? 'opacity-60' : 'cursor-pointer'}`}
        >
          <input
            ref={tick}
            type="checkbox"
            checked={free.length === 0 || (isAll && chosen.length > 0)}
            disabled={free.length === 0}
            onChange={() =>
              onChange(isAll ? [] : free.map(({ source }) => source))
            }
            aria-label={input.name}
            className="h-4 w-4 shrink-0 rounded accent-primary dark:[color-scheme:dark] focus:outline-none focus-visible:ring-2 focus-visible:ring-focus"
          />
          <Icon
            aria-hidden="true"
            strokeWidth={1.5}
            className="h-4 w-4 shrink-0 text-fg-label"
          />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-medium text-fg">
              {input.kind === 'console'
                ? t('virtual.inputs.overUsb', { name: input.name })
                : input.name}
            </span>
            <span
              className={`block text-xs ${input.failed ? 'text-warning' : 'text-fg-hint'}`}
            >
              {detail}
            </span>
          </span>
          <LevelBar
            meterId={`input:${key}`}
            className="h-1.5 w-16 shrink-0 sm:w-24"
          />
        </label>
        {/* The bars line up whether a row opens or not. */}
        {!canOpen && (
          <span aria-hidden="true" className="mx-1 w-9 shrink-0 touch:w-11" />
        )}
        {canOpen && (
          <button
            type="button"
            onClick={() => setIsOpen((open) => !open)}
            aria-expanded={isOpen}
            aria-label={t('virtual.inputs.choose', { name: input.name })}
            data-tooltip={t('virtual.inputs.chooseHint')}
            data-testid={`virtual-input-${key}-open`}
            className="mx-1 grid h-9 w-9 shrink-0 place-items-center rounded-lg text-fg-label hover:bg-hover hover:text-fg focus:outline-none focus-visible:ring-1 focus-visible:ring-focus touch:h-11 touch:w-11"
          >
            <ChevronDown
              aria-hidden="true"
              strokeWidth={1.5}
              className={`h-4 w-4 ${isOpen ? 'rotate-180' : ''}`}
            />
          </button>
        )}
      </div>
      {isOpen && (
        <InputChannels
          input={input}
          chosen={chosen}
          taken={taken}
          onChange={onChange}
        />
      )}
    </li>
  )
}
