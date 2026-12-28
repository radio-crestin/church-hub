import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useEffectOnChange } from '~/hooks/useEffectOnChange'
import { Button } from '~/ui/button'
import { NativeSelect } from '~/ui/select/NativeSelect'
import { NumberField } from './NumberField'
import { ObsInputs } from './ObsInputs'
import { useMixingConsole } from '../../hooks/useMixingConsole'
import { HostFxDialog } from '../../hostfx/components/HostFxDialog'
import { useBroadcastAction } from '../hooks/useBroadcastAction'
import type { Output, OutputStatus, OutputTarget } from '../types'

const TARGETS: OutputTarget[] = ['obs', 'relay', 'none']

interface OutputDialogProps {
  output: Output
  status: OutputStatus | null | undefined
  onClose: () => void
}

/**
 * Where the broadcast mix goes: OBS (Church Hub makes its two Media Sources, the mix and the backup), Church Hub's
 * own stream, or nowhere; its port and bitrate; the USB inputs the backup takes; and what OBS has now, with a
 * warning when OBS plays other sound that the stream would hear twice. Changing it needs the setup permission.
 */
export function OutputDialog({ output, status, onClose }: OutputDialogProps) {
  const { t } = useTranslation('mixing')
  const { canSetup } = useMixingConsole()
  const set = useBroadcastAction<Partial<Output>>('broadcast_output')
  const backupId = useId()
  const [backup, setBackup] = useState(output.backup.join(', '))
  useEffectOnChange(() => setBackup(output.backup.join(', ')), [output.backup])
  const commitBackup = () => {
    const inputs = backup
      .split(/[\s,]+/)
      .filter(Boolean)
      .map(Number)
    const valid =
      inputs.length <= 2 && inputs.every((n) => Number.isInteger(n) && n >= 1)
    if (!valid) return setBackup(output.backup.join(', '))
    if (inputs.join(',') !== output.backup.join(','))
      set.run({ backup: inputs })
  }
  const disabled = !canSetup || set.isPending
  return (
    <HostFxDialog
      title={t('broadcast.output.title')}
      description={t('broadcast.output.description')}
      onClose={onClose}
      footer={<Button onClick={onClose}>{t('hostFx.close')}</Button>}
      testId="broadcast-output"
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="flex flex-col gap-1 sm:col-span-2">
          <span className="text-xs font-medium text-fg-label">
            {t('broadcast.output.targetField')}
          </span>
          <NativeSelect
            id="broadcast-output-target"
            value={output.target}
            options={TARGETS.map((value) => ({
              value,
              label: t(`broadcast.output.target.${value}`),
            }))}
            disabled={disabled}
            onChange={(target) => set.run({ target })}
            testId="broadcast-output-target"
          />
        </label>
        <NumberField
          label={t('broadcast.output.port')}
          unit=""
          value={output.port}
          min={1024}
          max={65_534}
          disabled={disabled}
          onCommit={(port) => set.run({ port })}
          testId="broadcast-output-port"
        />
        {/* OBS gets the sound uncompressed. */}
        {output.target === 'relay' && (
          <NumberField
            label={t('broadcast.output.bitrate')}
            unit="kbps"
            value={output.bitrateKbps}
            min={64}
            max={320}
            step={32}
            disabled={disabled}
            onCommit={(bitrateKbps) => set.run({ bitrateKbps })}
            testId="broadcast-output-bitrate"
          />
        )}
        <label htmlFor={backupId} className="flex flex-col gap-1 sm:col-span-2">
          <span className="text-xs font-medium text-fg-label">
            {t('broadcast.output.backup')}
          </span>
          <input
            id={backupId}
            value={backup}
            disabled={disabled}
            inputMode="numeric"
            placeholder="15, 16"
            onChange={(event) => setBackup(event.target.value)}
            onBlur={commitBackup}
            onKeyDown={(event) => event.key === 'Enter' && commitBackup()}
            data-testid="broadcast-output-backup"
            className="h-9 w-full rounded-[10px] bg-field px-3 text-sm text-fg placeholder:text-fg-hint focus:outline-none focus:ring-1 focus:ring-inset focus:ring-focus disabled:cursor-not-allowed disabled:text-fg-hint max-md:h-11 max-md:text-base"
          />
          <span className="text-xs text-fg-hint">
            {t('broadcast.output.backupHint')}
          </span>
        </label>
      </div>
      {!canSetup && (
        <p className="mt-4 text-sm text-fg-hint">
          {t('broadcast.output.needsSetup')}
        </p>
      )}
      {output.target === 'obs' && status?.obs && <ObsInputs obs={status.obs} />}
    </HostFxDialog>
  )
}
