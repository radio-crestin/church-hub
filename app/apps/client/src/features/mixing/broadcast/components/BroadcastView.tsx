import { Plus } from 'lucide-react'
import { useContext, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { AiMixingSetup } from './AiMixingSetup'
import { BroadcastDesk } from './BroadcastDesk'
import { BroadcastSwitch } from './BroadcastSwitch'
import { DeviceChain } from './DeviceChain'
import { LostCards } from './LostCards'
import { LoudnessPanel } from './LoudnessPanel'
import { MixStopped } from './MixStopped'
import { OnAirControls } from './OnAirControls'
import { OnAirState } from './OnAirState'
import { OutputDialog } from './OutputDialog'
import { PlaybackBar } from './PlaybackBar'
import { ProfileMenu } from './ProfileMenu'
import { ProfilesDialog } from './ProfilesDialog'
import { SoloBar } from './SoloBar'
import { MixerBar } from '../../components/mixer/MixerBar'
import { BarButton } from '../../components/workspace/BarButton'
import { useMixingConsole } from '../../hooks/useMixingConsole'
import { useMeterWatch } from '../../meters/hooks/useMeterWatch'
import { useMixers } from '../../mixers/hooks/useMixers'
import { AddInputsDialog } from '../../mixers/virtual/components/AddInputsDialog'
import { VirtualMixerSettingsDialog } from '../../mixers/virtual/components/VirtualMixerSettingsDialog'
import { VirtualMixerContext } from '../../mixers/virtual/context/VirtualMixerContext'
import { useRowHasAddInput } from '../../mixers/virtual/hooks/useRowHasAddInput'
import type { VirtualMixerDialog } from '../../mixers/virtual/types'
import { mixerName } from '../../mixers/virtual/utils/mixerName'
import { MixerInObs } from '../../obs/components/MixerInObs'
import { useBroadcast, useBroadcastStatus } from '../hooks/useBroadcast'
import { useShareBroadcastTarget } from '../hooks/useShareBroadcastTarget'
import type { BroadcastNode } from '../types'
import { atName } from '../utils/atName'

const BROADCAST = ['broadcast'] as const

interface BroadcastViewProps {
  /** The window open over the desk: from its own row, or the page's More menu. */
  dialog: VirtualMixerDialog | null
  onDialog: (dialog: VirtualMixerDialog | null) => void
}

/**
 * A virtual mixer's desk (Mixer, on a virtual mixer): where it is heard and how loud, the strips, and the selected strip's chain of effects
 * below. Over it, a row with its switch, the profile, what is on air, and Add input; what sets it up opens in windows, from the page's More menu. Its meters stream only while it
 * runs and the page is seen.
 */
export function BroadcastView({ dialog, onDialog }: BroadcastViewProps) {
  const { t } = useTranslation('mixing')
  const { canControl } = useMixingConsole()
  const hasAddInput = useRowHasAddInput()
  const saved = useBroadcast()
  const status = useBroadcastStatus()
  const [node, setNode] = useState<BroadcastNode>({ kind: 'master' })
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
      className="flex min-w-0 flex-1 flex-col gap-2"
      data-testid="broadcast-view"
    >
      <h1 className="sr-only">{name}</h1>
      <MixerBar>
        <BroadcastSwitch mixer={name} />
        {/* Off, nothing is on air to choose. */}
        {running && saved.data && status.data && (
          <OnAirControls saved={saved.data} status={status.data} />
        )}
        {saved.data && status.data && (
          <ProfileMenu
            saved={saved.data}
            status={status.data}
            onEdit={() => onDialog('profiles')}
          />
        )}
        {hasAddInput && canControl && (
          <div className="ml-auto flex">
            <BarButton
              icon={Plus}
              tooltip={t('virtual.controls.inputs')}
              onClick={() => onDialog('inputs')}
              testId="virtual-add-inputs-open"
            >
              {t('virtual.add.open')}
            </BarButton>
          </div>
        )}
      </MixerBar>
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
            onAddInputs={() => onDialog('inputs')}
          />
          <div className="max-md:order-1">
            <DeviceChain config={config} status={status.data} node={node} />
          </div>
        </>
      )}
      {dialog === 'inputs' && config && (
        <AddInputsDialog
          channels={config.channels}
          onClose={() => onDialog(null)}
        />
      )}
      {dialog === 'settings' && mixer && (
        <VirtualMixerSettingsDialog
          mixer={mixer}
          onClose={() => onDialog(null)}
          onRemoved={() => onDialog(null)}
        />
      )}
      {dialog === 'output' && config && (
        <OutputDialog
          output={config.output}
          status={status.data?.output}
          onClose={() => onDialog(null)}
        />
      )}
      {dialog === 'profiles' && config && (
        <ProfilesDialog
          config={config}
          status={status.data}
          onClose={() => onDialog(null)}
        />
      )}
    </div>
  )
}
