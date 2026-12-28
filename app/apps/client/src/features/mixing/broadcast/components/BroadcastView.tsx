import { useContext, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useIsPhone } from '~/hooks/useIsPhone'
import { AiMixingSetup } from './AiMixingSetup'
import { BroadcastDesk } from './BroadcastDesk'
import { DeviceChain } from './DeviceChain'
import { LostCards } from './LostCards'
import { LoudnessPanel } from './LoudnessPanel'
import { MixStopped } from './MixStopped'
import { OnAirControls } from './OnAirControls'
import { OnAirState } from './OnAirState'
import { OutputDialog } from './OutputDialog'
import { PlaybackBar } from './PlaybackBar'
import { ProfilesDialog } from './ProfilesDialog'
import { SoloBar } from './SoloBar'
import {
  VirtualMixerControls,
  type VirtualMixerDialog,
} from './VirtualMixerControls'
import { ControlBarPortal } from '../../components/workspace/ControlBarPortal'
import { useMeterWatch } from '../../meters/hooks/useMeterWatch'
import { useMixers } from '../../mixers/hooks/useMixers'
import { AddInputsDialog } from '../../mixers/virtual/components/AddInputsDialog'
import { VirtualMixerSettingsDialog } from '../../mixers/virtual/components/VirtualMixerSettingsDialog'
import { VirtualMixerContext } from '../../mixers/virtual/context/VirtualMixerContext'
import { mixerName } from '../../mixers/virtual/utils/mixerName'
import { MixerInObs } from '../../obs/components/MixerInObs'
import { useBroadcast, useBroadcastStatus } from '../hooks/useBroadcast'
import { useShareBroadcastTarget } from '../hooks/useShareBroadcastTarget'
import type { BroadcastNode } from '../types'
import { atName } from '../utils/atName'

const BROADCAST = ['broadcast'] as const

/**
 * A virtual mixer's desk (Mixer, on a virtual mixer): where it is heard and how loud, the strips, and the selected strip's chain of effects
 * below. Its switch, what is on air, and its inputs, output, profiles and own settings in dialogs, are in the control bar. Its meters stream only while it
 * runs and the page is seen.
 */
export function BroadcastView() {
  const { t } = useTranslation('mixing')
  const saved = useBroadcast()
  const status = useBroadcastStatus()
  const [node, setNode] = useState<BroadcastNode>({ kind: 'master' })
  const [dialog, setDialog] = useState<VirtualMixerDialog | null>(null)
  const isPhone = useIsPhone()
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

  const onAir = saved.data && status.data && (
    <OnAirControls saved={saved.data} status={status.data} />
  )

  return (
    <div
      className="flex min-w-0 flex-1 flex-col gap-2"
      data-testid="broadcast-view"
    >
      <h1 className="sr-only">{name}</h1>
      <ControlBarPortal place="tabs">
        <VirtualMixerControls
          name={name}
          onOpen={setDialog}
          onAir={!isPhone && onAir}
          playsNow={running}
        />
      </ControlBarPortal>
      {/* Before OBS: it never gets an empty mix where AI Mixing's setup can come over first. */}
      <AiMixingSetup />
      {mixer && <MixerInObs mixer={mixer} status={status.data} />}
      {!running && mixer && saved.data && status.data && (
        <MixStopped
          saved={saved.data}
          status={status.data}
          mixerId={mixer.id}
        />
      )}
      {running && saved.data && status.data && (
        <>
          {isPhone && onAir && (
            <div className="rounded-xl border border-line bg-panel p-1.5">
              {onAir}
            </div>
          )}
          <OnAirState status={status.data} />
          <LostCards config={saved.data.config} status={status.data} />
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
          onRemoved={() => setDialog(null)}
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
