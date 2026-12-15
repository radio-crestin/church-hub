import { useTranslation } from 'react-i18next'

import type { LayerEditor } from '../../hooks/useLayerEditor'
import type { MixStrip } from '../../types'
import { resolveValue } from '../../utils/resolveValue'
import { valuesOfStrip } from '../../utils/stripParams'
import { stripTarget } from '../../utils/stripTarget'
import { ChannelStrip } from '../strip/ChannelStrip'

interface LayerStripProps {
  strip: MixStrip
  editor: LayerEditor
  layerName: string
  disabled: boolean
  isWide: boolean
  onOpen: (strip: MixStrip) => void
}

/** A strip as the edited scene has it: its own fader and mute, else the default mix's, else the console's; what the scene changes is marked. */
export function LayerStrip({
  strip,
  editor,
  layerName,
  disabled,
  isWide,
  onOpen,
}: LayerStripProps) {
  const { t } = useTranslation('mixing')
  const target = stripTarget(strip)
  const level = resolveValue(editor, { target, param: 'level' }, strip.level)
  const on = resolveValue(editor, { target, param: 'on' }, strip.on)
  const marksChanges = !editor.isDefault

  return (
    <ChannelStrip
      strip={{ ...strip, level: Number(level.value), on: Boolean(on.value) }}
      disabled={disabled}
      onWrite={editor.write}
      isWide={isWide}
      onOpen={() => onOpen(strip)}
      marks={{
        level: marksChanges && level.source === 'layer',
        on: marksChanges && on.source === 'layer',
        count: marksChanges ? valuesOfStrip(strip, editor.values).length : 0,
        levelFromConsole: level.source === 'console',
        changedLabel: t('scenes.changedIn', { name: layerName }),
      }}
    />
  )
}
