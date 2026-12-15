import { useCallback, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useMediaQuery } from '~/hooks/useMediaQuery'
import { ConsoleTile } from './ConsoleTile'
import { LayerStrip } from './LayerStrip'
import { SceneContext } from './SceneContext'
import { SceneSelector } from './SceneSelector'
import { type StripView, StripViewSwitch } from './StripViewSwitch'
import { useInitialLayer } from '../../hooks/useInitialLayer'
import { type LayerEditor, useLayerEditor } from '../../hooks/useLayerEditor'
import { useMixingConsole } from '../../hooks/useMixingConsole'
import { useSceneChoices } from '../../hooks/useSceneChoices'
import type { ConsoleKind, LayerRef, MixState, MixStrip } from '../../types'
import { sameLayer } from '../../utils/sameLayer'
import type { EditRights } from '../../utils/settingAccess'
import { ConsoleGate } from '../ConsoleGate'
import { ChangesInspector } from '../inspector/ChangesInspector'
import { ConsoleInspector } from '../inspector/ConsoleInspector'
import { StripInspector } from '../inspector/StripInspector'

type Inspected =
  | { kind: 'strip'; id: string }
  | { kind: 'console' }
  | { kind: 'changes' }
  | null

interface MixerTabProps {
  layer: LayerRef | undefined
  onLayerChange: (layer: LayerRef) => void
  onOpenSetup: () => void
}

const DESK_VIEWS = ['channels', 'buses'] as const
const PHONE_VIEWS = ['channels', 'buses', 'main', 'console'] as const

/**
 * The mix of one scene, song or the default, edited on the whole console:
 * every change is saved into the chosen mix at once (on air, it reaches the
 * console now), what it changes marked, each strip's every setting in the
 * inspector.
 */
export function MixerTab({ layer, onLayerChange, onOpenSetup }: MixerTabProps) {
  useInitialLayer(layer, onLayerChange)
  return (
    <ConsoleGate onOpenSetup={onOpenSetup}>
      {(mix) =>
        layer && (
          <LayerDesk mix={mix} layer={layer} onLayerChange={onLayerChange} />
        )
      }
    </ConsoleGate>
  )
}

interface LayerDeskProps {
  mix: MixState
  layer: LayerRef
  onLayerChange: (layer: LayerRef) => void
}

function LayerDesk({ mix, layer, onLayerChange }: LayerDeskProps) {
  const { t } = useTranslation('mixing')
  const { status, canControl, canSetup } = useMixingConsole()
  const isPhone = !useMediaQuery('(min-width: 640px)')
  const editor = useLayerEditor(layer)
  const layerName =
    useSceneChoices(layer).find((choice) => sameLayer(choice.layer, layer))
      ?.label ?? ''
  const [view, setView] = useState<StripView>('channels')
  const [inspected, setInspected] = useState<Inspected>(null)
  const rights: EditRights = { canControl, canSetup }
  const consoleKind = status?.console?.kind ?? 'x32'
  const close = useCallback(() => setInspected(null), [])
  const openStrip = useCallback(
    (strip: MixStrip) => setInspected({ kind: 'strip', id: strip.id }),
    [],
  )

  const allStrips = [...mix.channels, ...mix.buses, mix.main]
  const inspectedStrip =
    inspected?.kind === 'strip'
      ? allStrips.find((strip) => strip.id === inspected.id)
      : undefined
  const shownView = !isPhone && view === 'main' ? 'channels' : view
  const strips =
    shownView === 'main'
      ? [mix.main]
      : shownView === 'buses'
        ? mix.buses
        : mix.channels
  const changeCount = editor.values.length
  const consoleChanges = editor.isDefault
    ? 0
    : editor.values.filter((value) => value.target.kind === 'console').length

  const strip = (one: MixStrip) => (
    <LayerStrip
      key={one.id}
      strip={one}
      editor={editor}
      layerName={layerName}
      disabled={!canControl}
      isWide={isPhone}
      onOpen={openStrip}
    />
  )

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <div className="flex flex-col gap-1">
        <div className="flex items-center gap-2">
          <SceneSelector
            value={layer}
            onChange={(next) => {
              setInspected(null)
              onLayerChange(next)
            }}
          />
          <ChangesButton
            count={changeCount}
            isDefault={editor.isDefault}
            isOpen={inspected?.kind === 'changes'}
            onOpen={() => setInspected({ kind: 'changes' })}
          />
        </div>
        <SceneContext
          layer={layer}
          layerName={layerName}
          canControl={canControl}
        />
      </div>
      <StripViewSwitch
        value={shownView}
        views={isPhone ? PHONE_VIEWS : DESK_VIEWS}
        onChange={(next) =>
          next === 'console' ? setInspected({ kind: 'console' }) : setView(next)
        }
      />
      <div className="flex min-h-0 flex-1 gap-3">
        <div className="flex min-h-0 min-w-0 flex-1 gap-2">
          <section
            aria-label={t(`mixer.${shownView}`)}
            className="flex min-h-72 flex-1 snap-x gap-2 overflow-x-auto pb-1 scrollbar-thin max-sm:min-h-[26rem]"
          >
            {strips.map(strip)}
          </section>
          {!isPhone && (
            <div className="flex shrink-0 gap-2 border-l border-line pb-1 pl-2">
              {strip(mix.main)}
              <ConsoleTile
                changed={consoleChanges}
                isOpen={inspected?.kind === 'console'}
                onOpen={() => setInspected({ kind: 'console' })}
              />
            </div>
          )}
        </div>
        <Inspector
          inspected={inspected}
          strip={inspectedStrip}
          mix={mix}
          consoleKind={consoleKind}
          editor={editor}
          layerName={layerName}
          rights={rights}
          onClose={close}
        />
      </div>
    </div>
  )
}

interface InspectorProps {
  inspected: Inspected
  strip: MixStrip | undefined
  mix: MixState
  consoleKind: ConsoleKind
  editor: LayerEditor
  layerName: string
  rights: EditRights
  onClose: () => void
}

function Inspector({ inspected, strip, ...props }: InspectorProps) {
  if (inspected?.kind === 'changes') return <ChangesInspector {...props} />
  if (inspected?.kind === 'console') return <ConsoleInspector {...props} />
  if (strip) return <StripInspector key={strip.id} strip={strip} {...props} />
  return null
}

interface ChangesButtonProps {
  count: number
  isDefault: boolean
  isOpen: boolean
  onOpen: () => void
}

/** "3 changes": every value the chosen scene overrides (or the default mix saves), listed. */
function ChangesButton({
  count,
  isDefault,
  isOpen,
  onOpen,
}: ChangesButtonProps) {
  const { t } = useTranslation('mixing')
  return (
    <button
      type="button"
      aria-expanded={isOpen}
      onClick={onOpen}
      data-testid="mixing-changes-count"
      data-count={count}
      className="flex h-11 shrink-0 items-center rounded-lg px-3 text-sm text-fg-label transition-colors hover:bg-hover hover:text-fg focus:outline-none focus-visible:ring-1 focus-visible:ring-focus"
    >
      {t(isDefault ? 'scenes.savedCount' : 'scenes.changesCount', { count })}
    </button>
  )
}
