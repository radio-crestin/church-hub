import { Plus, SlidersHorizontal } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import { AddInsertDialog } from './AddInsertDialog'
import { ChannelSettings } from './ChannelSettings'
import { InsertNote } from './InsertNote'
import { useMixingConsole } from '../../hooks/useMixingConsole'
import { EffectCard } from '../../hostfx/components/EffectCard'
import { useHostFxEffects } from '../../hostfx/hooks/useHostFxEffects'
import { useBroadcastAction } from '../hooks/useBroadcastAction'
import type {
  BroadcastConfig,
  BroadcastNode,
  BroadcastStatus,
  Insert,
} from '../types'
import { atName } from '../utils/atName'
import { nodeKey } from '../utils/nodeKey'
import { sameNode } from '../utils/sameNode'
import { selectedPart } from '../utils/selectedPart'

/** As many inserts as a chain holds (the server's limit). */
const MAX_INSERTS = 8

type InsertChange = {
  at: string
  insert: string
  params?: Record<string, number>
  bypass?: boolean
  preset?: string
}

interface DeviceChainProps {
  config: BroadcastConfig
  status: BroadcastStatus | undefined
  node: BroadcastNode
}

/**
 * The selected strip's inserts as a chain of devices, like Ableton's detail view: one card per insert in signal
 * order, with its knobs, bypass, presets and the gain it takes off in red; why the mix passes one by ("needs a GPU")
 * and what it adds in latency; "+" to add one; a channel's own settings from the header.
 */
export function DeviceChain({ config, status, node }: DeviceChainProps) {
  const { t } = useTranslation('mixing')
  const { canControl } = useMixingConsole()
  const { data: catalog } = useHostFxEffects()
  const [adding, setAdding] = useState(false)
  const [settings, setSettings] = useState(false)
  const set = useBroadcastAction<InsertChange>('broadcast_insert_set')
  const remove = useBroadcastAction<{ at: string; insert: string }>(
    'broadcast_insert_remove',
  )
  const part = selectedPart(config, node)
  if (!part) return null
  const at = atName(config, node)
  const key = nodeKey(node)
  const chain: Insert[] = part.inserts
  const running = (status?.inserts ?? []).filter((i) => sameNode(i.node, node))
  const effects = catalog?.effects ?? []

  return (
    <section
      aria-label={t('broadcast.chain.title', { name: part.name })}
      data-testid="broadcast-chain"
      className="rounded-xl border border-line bg-panel"
    >
      <header className="flex min-h-12 items-center gap-2 border-b border-line py-1.5 pr-2 pl-4">
        <h3 className="min-w-0 flex-1 truncate text-sm font-semibold text-fg">
          {part.name}
        </h3>
        {node.kind === 'channel' && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setSettings(true)}
            data-testid="broadcast-channel-settings"
          >
            <SlidersHorizontal size={16} strokeWidth={1.5} aria-hidden="true" />
            {t('broadcast.strip.settings')}
          </Button>
        )}
        {canControl && (
          <Button
            variant="secondary"
            size="sm"
            disabled={chain.length >= MAX_INSERTS}
            onClick={() => setAdding(true)}
            data-testid="broadcast-insert-add"
          >
            <Plus size={16} strokeWidth={1.5} aria-hidden="true" />
            {t('broadcast.chain.add')}
          </Button>
        )}
      </header>
      <div className="flex items-stretch gap-2 overflow-x-auto p-2.5 scrollbar-thin max-sm:flex-col">
        {chain.map((insert) => {
          const live = running.find((i) => i.id === insert.id)
          return (
            <div key={insert.id} className="flex shrink-0 flex-col gap-1">
              <EffectCard
                slotId={key}
                effect={insert}
                info={effects.find((e) => e.id === insert.effect)}
                live={undefined}
                canControl={canControl}
                onSet={(change) =>
                  set.run({ at, insert: insert.id, ...change })
                }
                onRemove={() => remove.run({ at, insert: insert.id })}
                testId={`broadcast-insert-${insert.id}`}
                reductionId={`broadcast:${key}:${insert.id}`}
              />
              <InsertNote live={live} />
            </div>
          )
        })}
        {chain.length === 0 && (
          <p className="self-center px-2 py-6 text-sm text-fg-hint">
            {t('broadcast.chain.empty')}
          </p>
        )}
      </div>
      {adding && (
        <AddInsertDialog
          at={at}
          name={part.name}
          onClose={() => setAdding(false)}
        />
      )}
      {settings && node.kind === 'channel' && (
        <ChannelSettings
          config={config}
          index={node.index}
          onClose={() => setSettings(false)}
        />
      )}
    </section>
  )
}
