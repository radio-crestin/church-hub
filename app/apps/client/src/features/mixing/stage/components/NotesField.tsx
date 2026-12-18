interface NotesFieldProps {
  id: string
  value: string
  onChange: (value: string) => void
  placeholder?: string
  disabled?: boolean
}

/** A few lines of free text: placement, what was set on the channel. */
export function NotesField({
  id,
  value,
  onChange,
  placeholder,
  disabled,
}: NotesFieldProps) {
  return (
    <textarea
      id={id}
      value={value}
      rows={3}
      disabled={disabled}
      placeholder={placeholder}
      onChange={(e) => onChange(e.target.value)}
      className="w-full resize-y rounded-[10px] bg-field px-3 py-2 text-base text-fg placeholder:text-fg-hint focus:outline-none focus:ring-1 focus:ring-inset focus:ring-focus disabled:opacity-50 md:text-sm"
    />
  )
}
