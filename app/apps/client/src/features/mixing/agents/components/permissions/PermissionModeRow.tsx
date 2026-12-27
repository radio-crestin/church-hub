import { useTranslation } from 'react-i18next'

import { Label } from '~/ui/label'
import { NativeSelect } from '~/ui/select'
import { COMMAND_MODES, type CommandMode } from '../../permissionModes'

interface PermissionModeRowProps {
  agent: 'claudeCode' | 'codex'
  name: string
  value: CommandMode | undefined
  disabled: boolean
  onChange: (mode: CommandMode) => void
  /** Where this computer keeps the agent from doing as chosen. */
  note?: string
}

/** Whether one agent runs commands: the choice, and a line on what it lets the agent do. */
export function PermissionModeRow({
  agent,
  name,
  value,
  disabled,
  onChange,
  note,
}: PermissionModeRowProps) {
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
            options={COMMAND_MODES.map((mode) => ({
              value: mode,
              label: t(`agents.permissions.modes.${mode}.label`),
            }))}
          />
        )}
        {value && (
          <p className="text-sm text-fg-hint" data-testid={`${id}-description`}>
            {t(`agents.permissions.modes.${value}.description`)}
          </p>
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
