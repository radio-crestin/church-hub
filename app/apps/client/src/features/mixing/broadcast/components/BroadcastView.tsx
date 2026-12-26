<<<<<<< HEAD
import {
  ChevronLeft,
  ListChecks,
  Plus,
  Radio,
  SlidersHorizontal,
} from 'lucide-react'
import { useContext, useState } from 'react'
=======
import { ListChecks, Radio } from 'lucide-react'
import { useState } from 'react'
>>>>>>> a6e1caee8ddd14763ac59fd2d53f2217136b4302
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import { AiMixingSetup } from './AiMixingSetup'
import { BroadcastDesk } from './BroadcastDesk'
import { BroadcastSwitch } from './BroadcastSwitch'
import { DeviceChain } from './DeviceChain'
import { LoudnessPanel } from './LoudnessPanel'
import { MixStopped } from './MixStopped'
import { OnAirBar } from './OnAirBar'
import { OutputDialog } from './OutputDialog'
import { PlaybackBar } from './PlaybackBar'
import { ProfilesDialog } from './ProfilesDialog'
import { SoloBar } from './SoloBar'
import { useMixingConsole } from '../../hooks/useMixingConsole'
import { useMeterWatch } from '../../meters/hooks/useMeterWatch'
<<<<<<< HEAD
import { useMixers } from '../../mixers/hooks/useMixers'
import { AddInputsDialog } from '../../mixers/virtual/components/AddInputsDialog'
import { VirtualMixerSettingsDialog } from '../../mixers/virtual/components/VirtualMixerSettingsDialog'
import { VirtualMixerContext } from '../../mixers/virtual/context/VirtualMixerContext'
import { mixerName } from '../../mixers/virtual/utils/mixerName'
=======
>>>>>>> a6e1caee8ddd14763ac59fd2d53f2217136b4302
import { useBroadcast, useBroadcastStatus } from '../hooks/useBroadcast'
import { useShareBroadcastTarget } from '../hooks/useShareBroadcastTarget'
import type { BroadcastNode } from '../types'
import { atName } from '../utils/atName'

const BROADCAST = ['broadcast'] as const

/**
<<<<<<< HEAD
 * A virtual mixer's desk, full width: its switch, what is on air and how loud, the strips, and the selected strip's chain of
 * effects below; its inputs, output, profiles and own settings in dialogs. Its meters stream only while it runs and the page is seen.
=======
 * The virtual mixer's desk (Mixer, on the virtual mixer): its switch: what is on air and how loud, the strips, and the selected strip's chain of
 * effects below; its output and profiles in dialogs. Its meters stream only while it runs and the page is seen.
>>>>>>> a6e1caee8ddd14763ac59fd2d53f2217136b4302
 */
export function BroadcastView() {
  const { t } = useTranslation('mixing')
  const saved = useBroadcast()
  const status = useBroadcastStatus()
  const [node, setNode] = useState<BroadcastNode>({ kind: 'master' })
  const [dialog, setDialog] = useState<
    'inputs' | 'output' | 'profiles' | 'settings' | null
  >(null)
  const { canControl } = useMixingConsole()
  const { data: mixers = [] } = useMixers()
  const shown = useContext(VirtualMixerContext)
  const mixer = mixers.find((m) =>
    shown === null ? m.virtual?.playing : m.id === shown,
  )
  const name = mixer && mixerName(mixer, t)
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
<<<<<<< HEAD
        <button
          type="button"
          onClick={onBack}
          data-testid="broadcast-back"
          className="-ml-2 flex min-h-11 items-center gap-1 rounded-lg px-2 text-sm text-fg-label hover:bg-hover hover:text-fg focus:outline-none focus-visible:ring-1 focus-visible:ring-focus"
        >
          <ChevronLeft size={16} strokeWidth={1.5} aria-hidden="true" />
          {t('broadcast.back')}
        </button>
        <h1 className="sr-only">{name}</h1>
        <BroadcastSwitch label={name} />
=======
        <h1 className="sr-only">{t('mixers.virtual')}</h1>
        <BroadcastSwitch />
>>>>>>> a6e1caee8ddd14763ac59fd2d53f2217136b4302
        <span className="ml-auto flex flex-wrap gap-2">
          {canControl && (
            <Button
              variant="raised"
              size="sm"
              onClick={() => setDialog('inputs')}
              data-testid="virtual-add-inputs-open"
            >
              <Plus size={16} strokeWidth={1.5} aria-hidden="true" />
              {t('virtual.add.open')}
            </Button>
          )}
          <Button
            variant="raised"
            size="sm"
            onClick={() => setDialog('settings')}
            data-testid="virtual-mixer-open-settings"
          >
            <SlidersHorizontal size={16} strokeWidth={1.5} aria-hidden="true" />
            {t('virtual.settings.title')}
          </Button>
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
      {!running && mixer && (
        <MixStopped
          saved={saved.data}
          status={status.data}
          mixerId={mixer.id}
        />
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
      <AiMixingSetup />
      {config && (
        <>
          <BroadcastDesk
            config={config}
            status={status.data}
            selected={node}
            onSelect={setNode}
            onAddInputs={() => setDialog('inputs')}
          />
          <div className="max-md:order-1">
            <DeviceChain config={config} status={status.data} node={node} />
          </div>
        </>
      )}
      {dialog === 'inputs' && config && (
        <AddInputsDialog
          channels={config.channels}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog === 'settings' && mixer && (
        <VirtualMixerSettingsDialog
          mixer={mixer}
          onClose={() => setDialog(null)}
          onRemoved={onBack}
        />
      )}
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
