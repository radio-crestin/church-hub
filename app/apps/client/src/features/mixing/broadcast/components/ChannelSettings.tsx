import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import { CommitInput } from '~/ui/input'
import { NativeSelect } from '~/ui/select/NativeSelect'
import { Switch } from '~/ui/switch/Switch'
import { NumberField } from './NumberField'
import { SourceField } from './SourceField'
import { useMixingConsole } from '../../hooks/useMixingConsole'
import { HostFxDialog } from '../../hostfx/components/HostFxDialog'
import { useBroadcastStatus } from '../hooks/useBroadcast'
import { useBroadcastAction } from '../hooks/useBroadcastAction'
import type { BroadcastConfig, Follow, Strip } from '../types'
import { isInputLost } from '../utils/isInputLost'
import { sourceText } from '../utils/sourceText'

const OWN_FOLLOWS: Follow[] = ['alwaysOn', 'alwaysOff']
const FOLLOWS: Follow[] = ['console', ...OWN_FOLLOWS]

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
 * A broadcast channel's settings: its name, the input it takes, when it is on air, its trim, polarity, delay (to line
 * a far mic up), the group it feeds and its sends to the effects buses; and taking it off the mixer. Each value is sent
 * as it is set.
 */
export function ChannelSettings({
  config,
  index,
  onClose,
}: ChannelSettingsProps) {
  const { t } = useTranslation('mixing')
  const { canControl } = useMixingConsole()
  const { data: status } = useBroadcastStatus()
  const set = useBroadcastAction<ChannelChange>('broadcast_channel_set')
  const apply = useBroadcastAction<{ config: BroadcastConfig; label: string }>(
    'broadcast_apply',
  )
  const rename = useBroadcastAction<{ channel: string; name: string }>(
    'broadcast_channel_rename',
  )
  const remove = useBroadcastAction<{ channel: string }>(
    'broadcast_channel_remove',
  )
  const channel = config.channels[index]
  if (!channel) return null
  const { strip } = channel
  const write = (change: Omit<ChannelChange, 'channel'>) =>
    set.run({ channel: channel.name, ...change })
  const setSource = ({ device, source }: Pick<Strip, 'device' | 'source'>) => {
    const { device: _before, ...rest } = channel
    // Only a channel from the console can follow it.
    const follow =
      device && rest.follow === 'console' ? 'alwaysOn' : rest.follow
    const next: Strip = { ...rest, ...(device && { device }), source, follow }
    const channels = config.channels.map((c, i) => (i === index ? next : c))
    apply.run({
      config: { ...config, channels },
      label: t('broadcast.strip.sourceChanged', {
        name: channel.name,
        input: sourceText(next, channels, t),
      }),
    })
  }
  const disabled = !canControl
  const follows =
    channel.device && channel.follow !== 'console' ? OWN_FOLLOWS : FOLLOWS
  return (
    <HostFxDialog
      title={t('broadcast.strip.settingsTitle', { name: channel.name })}
      onClose={onClose}
      footer={
        <>
          <Button
            variant="ghost"
            disabled={disabled || remove.isPending}
            onClick={() => remove.run({ channel: channel.name }, onClose)}
            className="mr-auto text-danger hover:text-danger"
            data-testid="broadcast-setting-remove"
          >
            {t('virtual.channel.remove')}
          </Button>
          <Button onClick={onClose}>{t('hostFx.close')}</Button>
        </>
      }
      testId="broadcast-channel-settings-dialog"
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="flex flex-col gap-1">
          <span className="text-xs font-medium text-fg-label">
            {t('virtual.name')}
          </span>
          <CommitInput
            value={channel.name}
            maxLength={60}
            disabled={disabled}
            onCommit={(name) => rename.run({ channel: channel.name, name })}
            testId="broadcast-setting-name"
          />
        </label>
        <SourceField
          channel={channel}
          channels={config.channels}
          isLost={channel.device !== undefined && isInputLost(status, index)}
          disabled={disabled}
          onChange={setSource}
        />
        <label className="flex flex-col gap-1">
          <span className="text-xs font-medium text-fg-label">
            {t('broadcast.strip.followField')}
          </span>
          <NativeSelect
            id="broadcast-setting-follow"
            value={channel.follow}
            options={follows.map((value) => ({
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
