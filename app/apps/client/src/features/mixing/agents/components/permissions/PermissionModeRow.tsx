import { useTranslation } from 'react-i18next'

import { Label } from '~/ui/label'
import { NativeSelect } from '~/ui/select'

interface PermissionModeRowProps<T extends string> {
  /** `claudeCode` or `codex`: its strings under `agents.permissions.modes`. */
  agent: 'claudeCode' | 'codex'
  name: string
  modes: readonly T[]
  value: T | undefined
  disabled: boolean
  onChange: (mode: T) => void
}

/** One agent's permission mode: the choice, and a line on what it lets the agent do. */
export function PermissionModeRow<T extends string>({
  agent,
  name,
  modes,
  value,
  disabled,
  onChange,
}: PermissionModeRowProps<T>) {
  const { t } = useTranslation('mixing')
  const id = `mixing-permission-${agent}`
  return (
    <div className="grid gap-x-4 gap-y-1.5 border-t border-line py-3 first:border-t-0 first:pt-0 sm:grid-cols-[9rem_minmax(0,20rem)]">
      <Label htmlFor={id} className="sm:pt-2">
        {name}
      </Label>
      <div className="flex flex-col gap-1.5">
        {value && (
          <NativeSelect
            id={id}
            testId={id}
            value={value}
            disabled={disabled}
            onChange={onChange}
            options={modes.map((mode) => ({
              value: mode,
              label: t(`agents.permissions.modes.${agent}.${mode}.label`),
            }))}
          />
        )}
        {value && (
          <p className="text-sm text-fg-hint" data-testid={`${id}-description`}>
            {t(`agents.permissions.modes.${agent}.${value}.description`)}
          </p>
        )}
      </div>
    </div>
  )
}
