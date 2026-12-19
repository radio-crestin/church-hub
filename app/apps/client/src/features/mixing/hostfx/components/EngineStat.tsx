interface EngineStatProps {
  value: string
  label: string
  testId?: string
}

/** One figure of the engine bar: the value, and what it is under it. */
export function EngineStat({ value, label, testId }: EngineStatProps) {
  return (
    <div className="flex min-w-0 flex-col" data-testid={testId}>
      <span className="truncate text-sm font-semibold tabular-nums text-fg">
        {value}
      </span>
      <span className="truncate text-xs text-fg-hint">{label}</span>
    </div>
  )
}
