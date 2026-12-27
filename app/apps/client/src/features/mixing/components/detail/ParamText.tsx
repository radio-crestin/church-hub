import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useEffectOnChange } from '~/hooks/useEffectOnChange'
import type { ParamWrite } from './paramWrite'
import { paramTestId } from './paramWrite'
import { useInfo } from '../../hooks/useInfoLine'
import type { MixParamInfo } from '../../types'
import { deviceParamLabel } from '../../utils/deviceParamLabel'
import { mixTargetKey } from '../../utils/mixValueKey'
import { paramInfoText } from '../../utils/paramInfoText'

interface ParamTextProps {
  info: MixParamInfo
  disabled?: boolean
  onWrite: ParamWrite
  label?: string
}

/** The console keeps up to 12 characters of a name. */
const MAX_LENGTH = 12

/** The console's name for a strip, a snapshot slot or the mixer: typed in, set on Enter or on leaving it, Escape puts it back. */
export function ParamText({ info, disabled, onWrite, label }: ParamTextProps) {
  const { t } = useTranslation('mixing')
  const id = useId()
  const name = label ?? deviceParamLabel(info.param, t)
  const value = info.value === null ? '' : String(info.value)
  const [text, setText] = useState(value)
  // The console's name wins whenever it changes, unless it is being typed over.
  const [editing, setEditing] = useState(false)
  useEffectOnChange(() => {
    if (!editing) setText(value)
  }, [value, editing])
  const infoProps = useInfo(
    t('controls.info', {
      info: paramInfoText(info, name, t),
      value,
      hint: t('detail.setup.nameHint'),
    }),
  )
  const commit = () => {
    setEditing(false)
    const next = text.trim()
    if (next !== value) onWrite(info, next)
  }
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <label htmlFor={id} className="truncate text-xs text-fg-label">
        {name}
      </label>
      <input
        id={id}
        value={text}
        maxLength={MAX_LENGTH}
        disabled={disabled || info.readonly}
        spellCheck={false}
        onFocus={() => {
          setEditing(true)
          infoProps.onFocus()
        }}
        onChange={(event) => setText(event.target.value)}
        onKeyDown={(event) => {
          event.stopPropagation()
          if (event.key === 'Enter') event.currentTarget.blur()
          if (event.key === 'Escape') {
            setText(value)
            setEditing(false)
            event.currentTarget.blur()
          }
        }}
        onBlur={() => {
          if (editing) commit()
          infoProps.onBlur()
        }}
        onPointerEnter={infoProps.onPointerEnter}
        onPointerLeave={infoProps.onPointerLeave}
        data-testid={paramTestId(info, mixTargetKey(info.target))}
        className="h-8 w-full min-w-0 rounded-lg bg-field px-2 text-base text-fg focus:outline-none focus:ring-1 focus:ring-inset focus:ring-focus disabled:cursor-not-allowed disabled:text-fg-hint md:text-sm [@media(pointer:coarse)]:h-11"
      />
    </div>
  )
}
