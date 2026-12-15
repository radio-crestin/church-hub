import { RotateCcw } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import { InspectorPanel } from './InspectorPanel'
import { SettingList } from './SettingList'
import { SettingsSection } from './SettingsSection'
import { useConsoleSettings } from '../../hooks/useConsoleSettings'
import type { LayerEditor } from '../../hooks/useLayerEditor'
import type { ConsoleKind, MixState, MixStrip } from '../../types'
import { type EditRights, mayEditParam } from '../../utils/settingAccess'
import type { SettingItem } from '../../utils/settingItem'
import {
  STRIP_SECTIONS,
  type StripSection,
  settingSection,
} from '../../utils/settingSection'
import { stripNumberLabel } from '../../utils/stripNumberLabel'
import { valuesOfStrip } from '../../utils/stripParams'

interface StripInspectorProps {
  strip: MixStrip
  mix: MixState
  consoleKind: ConsoleKind
  editor: LayerEditor
  layerName: string
  rights: EditRights
  onClose: () => void
}

/** Every setting of one strip, its level, mute and pan first, the rest in sections that open on demand. */
export function StripInspector({
  strip,
  mix,
  consoleKind,
  editor,
  layerName,
  rights,
  onClose,
}: StripInspectorProps) {
  const { t } = useTranslation('mixing')
  const settings = useConsoleSettings(strip.id, true)
  const changes = editor.isDefault ? [] : valuesOfStrip(strip, editor.values)
  const revertible = changes.filter((value) => mayEditParam(value, rights))
  const name = strip.name || stripNumberLabel(strip, t)

  const sendName = (number: number) => {
    if (strip.kind !== 'channel') return t('inspector.matrix', { number })
    if (consoleKind === 'xair' && number > 6) {
      return t('inspector.fx', { number: number - 6 })
    }
    return (
      mix.buses.find((bus) => bus.number === number)?.name ||
      t('strip.bus', { number })
    )
  }
  const itemLabel = (item: SettingItem) =>
    item.kind === 'band'
      ? t('inspector.band', { number: item.number })
      : sendName(item.number)
  const inSection = (section: StripSection) =>
    (settings.data ?? []).filter(
      (setting) => settingSection(setting) === section,
    )

  return (
    <InspectorPanel
      title={name}
      subtitle={layerName}
      onClose={onClose}
      testId="mixing-inspector"
      actions={
        revertible.length > 0 && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => editor.revert(revertible)}
            data-testid="mixing-inspector-revert-strip"
          >
            <RotateCcw strokeWidth={1.75} className="h-3.5 w-3.5" />
            {t('scenes.revertStrip')}
          </Button>
        )
      }
    >
      {settings.isError && (
        <p className="py-3 text-sm text-fg-hint">{t('inspector.failed')}</p>
      )}
      {STRIP_SECTIONS.map((section) => {
        const rows = inSection(section)
        if (settings.data && rows.length === 0) return null
        return (
          <SettingsSection
            key={`${strip.id}-${section}`}
            id={section}
            title={t(`inspector.sections.${section}`)}
            changed={
              changes.filter((value) => settingSection(value) === section)
                .length
            }
            defaultOpen={section === 'level'}
          >
            {() => (
              <SettingList
                settings={rows}
                editor={editor}
                layerName={layerName}
                rights={rights}
                itemLabel={itemLabel}
              />
            )}
          </SettingsSection>
        )
      })}
    </InspectorPanel>
  )
}
