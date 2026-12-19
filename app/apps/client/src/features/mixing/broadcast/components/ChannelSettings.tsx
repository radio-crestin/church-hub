import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import { NativeSelect } from '~/ui/select/NativeSelect'
import { Switch } from '~/ui/switch/Switch'
import { NumberField } from './NumberField'
import { useMixingConsole } from '../../hooks/useMixingConsole'
import { HostFxDialog } from '../../hostfx/components/HostFxDialog'
import { useBroadcastAction } from '../hooks/useBroadcastAction'
import type { BroadcastConfig, Follow } from '../types'

const FOLLOWS: Follow[] = ['console', 'alwaysOn', 'alwaysOff']

type ChannelChange = {
  channel: string
  trimDb?: number
  invert?: boolean
  delayMs?: number
  group?: string
  sends?: Record<string, number>
  follow?: Follow
}

interface ChannelSettingsProps {
  config: BroadcastConfig
  index: number
  onClose: () => void
}

/**
 * A broadcast channel's settings: the USB input it takes, when it is on air, its trim, polarity, delay (to line a
 * far mic up), the group it feeds and its sends to the effects buses. Each value is sent as it is set.
 */
export function ChannelSettings({
  config,
  index,
  onClose,
}: ChannelSettingsProps) {
  const { t } = useTranslation('mixing')
  const { canControl } = useMixingConsole()
  const set = useBroadcastAction<ChannelChange>('broadcast_channel_set')
  const apply = useBroadcastAction<{ config: BroadcastConfig; label: string }>(
    'broadcast_apply',
  )
  const channel = config.channels[index]
  if (!channel) return null
  const { strip } = channel
  const write = (change: Omit<ChannelChange, 'channel'>) =>
    set.run({ channel: channel.name, ...change })
  const setSource = (source: number) =>
    apply.run({
      config: {
        ...config,
        channels: config.channels.map((c, i) =>
          i === index ? { ...c, source } : c,
        ),
      },
      label: t('broadcast.strip.sourceChanged', {
        name: channel.name,
        input: source,
      }),
    })
  const disabled = !canControl
  return (
    <HostFxDialog
      title={t('broadcast.strip.settingsTitle', { name: channel.name })}
      onClose={onClose}
      footer={<Button onClick={onClose}>{t('hostFx.close')}</Button>}
      testId="broadcast-channel-settings-dialog"
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <NumberField
          label={t('broadcast.strip.sourceField')}
          unit="USB"
          value={channel.source}
          min={1}
          max={64}
          disabled={disabled}
          onCommit={setSource}
          testId="broadcast-setting-source"
        />
        <label className="flex flex-col gap-1">
          <span className="text-xs font-medium text-fg-label">
            {t('broadcast.strip.followField')}
          </span>
          <NativeSelect
            id="broadcast-setting-follow"
            value={channel.follow}
            options={FOLLOWS.map((value) => ({
              value,
              label: t(`broadcast.strip.follow.${value}`),
            }))}
            disabled={disabled}
            onChange={(follow) => write({ follow })}
            testId="broadcast-setting-follow"
          />
        </label>
        <NumberField
          label={t('broadcast.strip.trim')}
          unit="dB"
          value={strip.trimDb}
          min={-40}
          max={40}
          step={0.5}
          disabled={disabled}
          onCommit={(trimDb) => write({ trimDb })}
          testId="broadcast-setting-trim"
        />
        <NumberField
          label={t('broadcast.strip.delay')}
          unit="ms"
          value={strip.delayMs}
          min={0}
          max={500}
          step={0.1}
          disabled={disabled}
          onCommit={(delayMs) => write({ delayMs })}
          testId="broadcast-setting-delay"
        />
        <label className="flex flex-col gap-1">
          <span className="text-xs font-medium text-fg-label">
            {t('broadcast.strip.group')}
          </span>
          <NativeSelect
            id="broadcast-setting-group"
            value={config.groups[strip.group]?.name ?? ''}
            options={config.groups.map((group) => ({
              value: group.name,
              label: group.name,
            }))}
            disabled={disabled}
            onChange={(group) => write({ group })}
            testId="broadcast-setting-group"
          />
        </label>
        <span className="flex min-h-11 items-center justify-between gap-3 self-end">
          <span id="broadcast-setting-invert-label" className="text-sm text-fg">
            {t('broadcast.strip.invert')}
          </span>
          <Switch
            checked={strip.invert}
            disabled={disabled}
            onCheckedChange={(invert) => write({ invert })}
            aria-labelledby="broadcast-setting-invert-label"
            data-testid="broadcast-setting-invert"
          />
        </span>
        {config.fx.map((bus, i) => (
          <NumberField
            key={bus.name}
            label={t('broadcast.strip.sendTo', { name: bus.name })}
            unit="dB"
            value={strip.sendsDb[i] ?? -90}
            min={-90}
            max={10}
            step={0.5}
            disabled={disabled}
            onCommit={(db) => write({ sends: { [bus.name]: db } })}
            testId={`broadcast-setting-send-${i}`}
          />
        ))}
      </div>
    </HostFxDialog>
  )
}
