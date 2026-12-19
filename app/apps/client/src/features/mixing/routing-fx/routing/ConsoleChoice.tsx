import { useId } from 'react'
import { useTranslation } from 'react-i18next'

import type { ParamWrite } from '../../components/detail/paramWrite'
import { useInfo } from '../../hooks/useInfoLine'
import type { MixParamInfo } from '../../types'

export interface ConsoleChoiceOption {
  value: string | number
  label: string
  /** Options with the same group are listed under it. */
  group?: string
}

interface ConsoleChoiceProps {
  info: MixParamInfo
  options: ConsoleChoiceOption[]
  /** Its name, for the label (shown or only read out) and the info line. */
  label: string
  /** Shows the label above the list; otherwise it is only read out. */
  showLabel?: boolean
  /** What it does, for the info line. */
  help: string
  disabled?: boolean
  onWrite: ParamWrite
}

/** A console parameter's test id: `mixing-console-routing-usb-03-src`. */
export function consoleTestId(address: string): string {
  return `mixing-console-${address.slice(1).replaceAll('/', '-')}`
}

/** One of a console parameter's choices, in words, as a compact list grouped when it is long. */
export function ConsoleChoice({
  info,
  options,
  label,
  showLabel,
  help,
  disabled,
  onWrite,
}: ConsoleChoiceProps) {
  const { t } = useTranslation('mixing')
  const id = useId()
  const current = options.find((option) => option.value === info.value)
  const infoProps = useInfo(
    t('controls.info', {
      info: help,
      value: current?.label ?? '',
      hint: t('detail.chooseHint'),
    }),
  )
  const groups = [...new Set(options.map((option) => option.group))]
  const optionsOf = (group: string | undefined) =>
    options
      .filter((option) => option.group === group)
      .map((option) => (
        <option key={option.value} value={String(option.value)}>
          {option.label}
        </option>
      ))
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <label
        htmlFor={id}
        className={showLabel ? 'truncate text-xs text-fg-label' : 'sr-only'}
      >
        {label}
      </label>
      <select
        id={id}
        value={current === undefined ? '' : String(current.value)}
        disabled={disabled || info.readonly}
        onChange={(event) => {
          const picked = options.find(
            (option) => String(option.value) === event.target.value,
          )
          if (picked) onWrite(info, picked.value)
        }}
        data-testid={consoleTestId(info.address)}
        {...infoProps}
        className="h-8 w-full min-w-0 rounded-lg bg-field px-2 text-base text-fg focus:outline-none focus:ring-1 focus:ring-inset focus:ring-focus disabled:cursor-not-allowed disabled:text-fg-hint max-md:h-11 md:text-sm [@media(pointer:coarse)]:h-11"
      >
        {current === undefined && <option value="">—</option>}
        {groups.map((group) =>
          group === undefined ? (
            optionsOf(undefined)
          ) : (
            <optgroup key={group} label={group}>
              {optionsOf(group)}
            </optgroup>
          ),
        )}
      </select>
    </div>
  )
}
