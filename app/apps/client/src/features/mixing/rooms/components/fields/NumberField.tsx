import { CommitField } from './CommitField'
import { parseMetres } from '../../utils/parseMetres'

interface NumberFieldProps {
  label: string
  value: number | undefined
  onCommit: (value: number) => void
  disabled: boolean
  suffix: string
  /** Decimals kept (2 = centimetres for metres). */
  decimals: number
  min?: number
  max?: number
  testId: string
}

/** A number typed in a field (a comma works too), clamped and rounded, saved on Enter or blur. */
export function NumberField({
  label,
  value,
  onCommit,
  disabled,
  suffix,
  decimals,
  min = Number.NEGATIVE_INFINITY,
  max = Number.POSITIVE_INFINITY,
  testId,
}: NumberFieldProps) {
  const format = (n: number) => String(Number(n.toFixed(decimals)))
  const parse = (text: string) => {
    if (text.trim() === '' && value === undefined) return ''
    const n = parseMetres(text)
    return n === null ? null : format(Math.min(max, Math.max(min, n)))
  }
  return (
    <CommitField
      label={label}
      value={value === undefined ? '' : format(value)}
      parse={parse}
      onCommit={(text) => onCommit(Number(text))}
      disabled={disabled}
      inputMode="decimal"
      suffix={suffix}
      testId={testId}
    />
  )
}
