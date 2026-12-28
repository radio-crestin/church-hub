import { Plus } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import { BroadcastStrip } from './BroadcastStrip'
import { BusStrip } from './BusStrip'
import { useMixingConsole } from '../../hooks/useMixingConsole'
import { useBroadcastAction } from '../hooks/useBroadcastAction'
import { useBroadcastWrite } from '../hooks/useBroadcastWrite'
import type {
  BroadcastConfig,
  BroadcastNode,
  BroadcastStatus,
  Follow,
} from '../types'
import { sameNode } from '../utils/sameNode'
import { stripSourceText } from '../utils/stripSourceText'

interface BroadcastDeskProps {
  config: BroadcastConfig
  status: BroadcastStatus | undefined
  selected: BroadcastNode
  onSelect: (node: BroadcastNode) => void
  /** Opens the window that adds sounds. */
  onAddInputs: () => void
}

type ChannelInput = {
  channel: string
  faderDb?: number
  pan?: number
  follow?: Follow
}

/**
 * The broadcast mix as a desk: its channels side by side (scrolling sideways on a phone), the groups, effects buses
 * and Master pinned on the right. A strip's name selects it, to show its chain below.
 */
export function BroadcastDesk({
  config,
  status,
  selected,
  onSelect,
  onAddInputs,
}: BroadcastDeskProps) {
  const { t } = useTranslation('mixing')
  const { canControl, isConnected } = useMixingConsole()
  const writeChannel = useBroadcastWrite<ChannelInput>('broadcast_channel_set')
  const writeBus = useBroadcastWrite<{ at: string; faderDb: number }>(
    'broadcast_bus_set',
  )
  const solo = useBroadcastAction<{ at: string; on: boolean }>('broadcast_solo')
  const soloed = new Set(status?.solo?.strips ?? [])
  const running = status?.running === true
  const isEmpty = config.channels.length === 0
  const toggleSolo = (at: string) => solo.run({ at, on: !soloed.has(at) })
  const buses = [
    ...config.groups.map((bus, index) => ({
      bus,
      kind: 'group' as const,
      node: { kind: 'group', index } as BroadcastNode,
      meterId: `broadcast:grp:${index}`,
      testId: `broadcast-bus-grp-${index}`,
    })),
    ...config.fx.map((bus, index) => ({
      bus,
      kind: 'fx' as const,
      node: { kind: 'fx', index } as BroadcastNode,
      meterId: `broadcast:fx:${index}`,
      testId: `broadcast-bus-fx-${index}`,
    })),
  ]

  return (
    <section
      aria-label={t('broadcast.desk')}
      className={`@container flex min-w-0 flex-[1_0_auto] gap-2 overflow-x-auto rounded-xl border border-line bg-app p-2 scrollbar-thin ${isEmpty ? 'flex-wrap' : ''}`}
    >
      {/* A wide desk scrolls its channels beside the groups and Master; a narrow one (a phone) scrolls as one row. With none, the message goes over the faders where it has no room beside them. */}
      <div
        className={`flex gap-1.5 scrollbar-thin @3xl:min-w-0 @3xl:flex-1 @3xl:shrink @3xl:overflow-x-auto ${isEmpty ? 'min-w-36 flex-1' : 'shrink-0'}`}
      >
        {config.channels.map((channel, index) => (
          <BroadcastStrip
            key={channel.name}
            index={index}
            channel={channel}
            detail={stripSourceText(channel, config.channels, t)}
            live={status?.channels?.[index]}
            selected={sameNode(selected, { kind: 'channel', index })}
            soloed={soloed.has(channel.name)}
            disabled={!canControl}
            canSolo={canControl && running}
            onSelect={() => onSelect({ kind: 'channel', index })}
            onWrite={(input, key, end) =>
              writeChannel(
                `${channel.name}:${key}`,
                { channel: channel.name, ...input },
                end,
              )
            }
            onSolo={() => toggleSolo(channel.name)}
          />
        ))}
        {isEmpty && (
          <div className="m-auto flex max-w-64 flex-col items-center gap-3 px-2 py-4">
            <p className="text-balance text-center text-sm text-fg-hint">
              {t(
                isConnected
                  ? 'broadcast.noChannelsConsole'
                  : 'broadcast.noChannels',
              )}
            </p>
            {canControl && (
              <Button
                variant="secondary"
                size="sm"
                onClick={onAddInputs}
                data-testid="virtual-add-inputs-empty"
                className="shrink-0 whitespace-nowrap"
              >
                <Plus size={16} strokeWidth={1.5} aria-hidden="true" />
                {t('virtual.add.open')}
              </Button>
            )}
          </div>
        )}
      </div>
      <div
        className={`flex shrink-0 gap-1.5 ${isEmpty ? '' : 'border-l border-line pl-2'}`}
      >
        {buses.map((item) => (
          <BusStrip
            key={item.testId}
            bus={item.bus}
            kind={item.kind}
            meterId={item.meterId}
            selected={sameNode(selected, item.node)}
            soloed={soloed.has(item.bus.name)}
            disabled={!canControl}
            canSolo={canControl && running}
            onSelect={() => onSelect(item.node)}
            onFader={(faderDb, end) =>
              writeBus(item.bus.name, { at: item.bus.name, faderDb }, end)
            }
            onSolo={() => toggleSolo(item.bus.name)}
            testId={item.testId}
          />
        ))}
        <BusStrip
          bus={config.master}
          kind="master"
          meterId="broadcast:master"
          selected={selected.kind === 'master'}
          soloed={soloed.has(config.master.name)}
          disabled={!canControl}
          canSolo={canControl && running}
          onSelect={() => onSelect({ kind: 'master' })}
          onFader={(faderDb, end) =>
            writeBus('master', { at: 'Master', faderDb }, end)
          }
          onSolo={() => toggleSolo('Master')}
          testId="broadcast-master"
        />
      </div>
    </section>
  )
}
