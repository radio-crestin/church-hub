import { Label } from '~/ui/label'
import { NativeSelect } from '~/ui/select'

interface AgentChoiceRowProps<T extends string> {
  id: string
  /** The agent's. */
  name: string
  options: readonly { value: T; label: string; description: string }[]
  value: T | undefined
  disabled: boolean
  onChange: (value: T) => void
  /** Where this computer keeps the agent from doing as chosen. */
  note?: string
}

/** One agent's setting in Settings › Mixing › AI agents: the choice, and a line on what it does. */
export function AgentChoiceRow<T extends string>({
  id,
  name,
  options,
  value,
  disabled,
  onChange,
  note,
}: AgentChoiceRowProps<T>) {
  const chosen = options.find((option) => option.value === value)
  return (
    <div className="grid gap-x-4 gap-y-1.5 border-t border-line py-3 first:border-t-0 first:pt-0 sm:grid-cols-[9rem_minmax(0,20rem)]">
      <Label htmlFor={id} className="sm:pt-2">
        {name}
      </Label>
      <div className="flex flex-col gap-1.5">
        {chosen && (
          <>
            <NativeSelect
              id={id}
              testId={id}
              value={chosen.value}
              disabled={disabled}
              onChange={onChange}
              options={options}
            />
            <p
              className="text-sm text-fg-hint"
              data-testid={`${id}-description`}
            >
              {chosen.description}
            </p>
          </>
        )}
        {note && (
          <p className="text-sm text-warning" data-testid={`${id}-note`}>
            {note}
          </p>
        )}
      </div>
    </div>
  )
}
