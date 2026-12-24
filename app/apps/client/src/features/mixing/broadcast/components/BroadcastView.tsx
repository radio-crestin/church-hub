import { ChevronLeft, FileInput, ListChecks, Radio } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import { BroadcastDesk } from './BroadcastDesk'
import { DeviceChain } from './DeviceChain'
import { ImportDialog } from './ImportDialog'
import { LoudnessPanel } from './LoudnessPanel'
import { OnAirBar } from './OnAirBar'
import { OutputDialog } from './OutputDialog'
import { PlaybackBar } from './PlaybackBar'
import { ProfilesDialog } from './ProfilesDialog'
import { SoloBar } from './SoloBar'
import { useMixingConsole } from '../../hooks/useMixingConsole'
import { useMeterWatch } from '../../meters/hooks/useMeterWatch'
import { MixerTag } from '../../mixers/components/MixerTag'
import { useBroadcast, useBroadcastStatus } from '../hooks/useBroadcast'
import { useShareBroadcastTarget } from '../hooks/useShareBroadcastTarget'
import type { BroadcastNode } from '../types'
import { atName } from '../utils/atName'

const BROADCAST = ['broadcast'] as const

/**
 * The broadcast mix's desk, full width: what is on air and how loud, the strips, and the selected strip's chain of
 * effects below; its output, profiles and import in dialogs. Its meters stream only while it runs and the page is seen.
 */
export function BroadcastView({ onBack }: { onBack: () => void }) {
  const { t } = useTranslation('mixing')
  const { canSetup } = useMixingConsole()
  const saved = useBroadcast()
  const status = useBroadcastStatus()
  const [node, setNode] = useState<BroadcastNode>({ kind: 'master' })
  const [dialog, setDialog] = useState<'output' | 'profiles' | 'import' | null>(
    null,
  )
  const running = status.data?.running === true
  useMeterWatch(BROADCAST, null, running)
  const config = saved.data?.config
  useShareBroadcastTarget(config ? atName(config, node) || null : null)

  return (
    <div
      className="flex min-w-0 flex-1 flex-col gap-3 p-3 sm:p-4"
      data-testid="broadcast-view"
    >
      <header className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <button
          type="button"
          onClick={onBack}
          data-testid="broadcast-back"
          className="-ml-2 flex min-h-11 items-center gap-1 rounded-lg px-2 text-sm text-fg-label hover:bg-hover hover:text-fg focus:outline-none focus-visible:ring-1 focus-visible:ring-focus"
        >
          <ChevronLeft size={16} strokeWidth={1.5} aria-hidden="true" />
          {t('broadcast.back')}
        </button>
        <h1 className="flex flex-wrap items-center gap-2 text-lg font-semibold text-fg">
          {t('broadcast.title')}
          <MixerTag kind="virtual" />
        </h1>
        <span className="ml-auto flex flex-wrap gap-2">
          {canSetup && (
            <Button
              variant="raised"
              size="sm"
              onClick={() => setDialog('import')}
              data-testid="broadcast-open-import"
            >
              <FileInput size={16} strokeWidth={1.5} aria-hidden="true" />
              {t('broadcast.import.open')}
            </Button>
          )}
          <Button
            variant="raised"
            size="sm"
            onClick={() => setDialog('profiles')}
            data-testid="broadcast-open-profiles"
          >
            <ListChecks size={16} strokeWidth={1.5} aria-hidden="true" />
            {t('broadcast.profiles.title')}
          </Button>
          <Button
            variant="raised"
            size="sm"
            onClick={() => setDialog('output')}
            data-testid="broadcast-open-output"
          >
            <Radio size={16} strokeWidth={1.5} aria-hidden="true" />
            {t('broadcast.output.title')}
          </Button>
        </span>
      </header>
      {!running && (
        <p
          className="rounded-xl border border-line bg-panel px-4 py-3 text-sm text-fg-label"
          data-testid="broadcast-stopped"
        >
          {saved.data?.live.enabled
            ? (status.data?.problem ?? t('broadcast.place.stopped'))
            : t('broadcast.place.disabled')}
        </p>
      )}
      {running && saved.data && status.data && (
        <>
          <OnAirBar saved={saved.data} status={status.data} />
          {/* On a phone the channels come first, on screen: the selected
              strip's chain follows the desk, then the loudness readout. */}
          <div className="max-md:order-2">
            <LoudnessPanel target={status.data.targetLufs} />
          </div>
          <SoloBar solo={status.data.solo} />
          <PlaybackBar playback={status.data.playback} />
        </>
      )}
      {config && (
        <>
          <BroadcastDesk
            config={config}
            status={status.data}
            selected={node}
            onSelect={setNode}
          />
          <div className="max-md:order-1">
            <DeviceChain config={config} status={status.data} node={node} />
          </div>
        </>
      )}
      {dialog === 'import' && <ImportDialog onClose={() => setDialog(null)} />}
      {dialog === 'output' && config && (
        <OutputDialog
          output={config.output}
          status={status.data?.output}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog === 'profiles' && config && (
        <ProfilesDialog
          config={config}
          status={status.data}
          onClose={() => setDialog(null)}
        />
      )}
    </div>
  )
}
