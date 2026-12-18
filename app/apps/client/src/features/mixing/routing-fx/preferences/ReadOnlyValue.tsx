interface ReadOnlyValueProps {
  label: string
  value: string
  testId: string
}

/** A console setting shown, not changed here (why is said in its group's line). */
export function ReadOnlyValue({ label, value, testId }: ReadOnlyValueProps) {
  return (
    <div className="flex w-36 min-w-0 flex-col gap-1">
      <span className="truncate text-xs text-fg-label">{label}</span>
      <span
        data-testid={testId}
        className="flex h-8 items-center truncate text-sm tabular-nums text-fg"
      >
        {value || '—'}
      </span>
    </div>
  )
}
