import { useTranslation } from 'react-i18next'

import { ConsolePrefixList } from './ConsolePrefixList'
import { InspectorPanel } from './InspectorPanel'
import { SettingsSection } from './SettingsSection'
import type { LayerEditor } from '../../hooks/useLayerEditor'
import type { ConsoleKind } from '../../types'
import {
  type ConsoleSection,
  consoleSections,
  isInSection,
} from '../../utils/consoleSections'
import type { EditRights } from '../../utils/settingAccess'

interface ConsoleInspectorProps {
  consoleKind: ConsoleKind
  editor: LayerEditor
  layerName: string
  rights: EditRights
  onClose: () => void
}

/** The console's own parts beyond its strips (DCAs, mute groups, effects, routing…), each read when opened. */
export function ConsoleInspector({
  consoleKind,
  editor,
  layerName,
  rights,
  onClose,
}: ConsoleInspectorProps) {
  const { t } = useTranslation('mixing')
  const changesIn = (section: ConsoleSection) =>
    editor.isDefault
      ? 0
      : editor.values.filter(
          (value) =>
            value.target.kind === 'console' &&
            isInSection(section, value.param),
        ).length

  return (
    <InspectorPanel
      title={t('strip.console')}
      subtitle={layerName}
      onClose={onClose}
      testId="mixing-inspector"
    >
      {consoleSections(consoleKind).map((section) => (
        <SettingsSection
          key={section.id}
          id={section.id}
          title={t(`inspector.console.${section.title}`, {
            number: section.number,
          })}
          changed={changesIn(section)}
        >
          {() =>
            section.prefixes.map((prefix) => (
              <ConsolePrefixList
                key={prefix}
                prefix={prefix}
                editor={editor}
                layerName={layerName}
                rights={rights}
                itemLabel={(item) =>
                  t(`inspector.console.item.${section.title}`, {
                    number: item.number,
                    defaultValue: String(item.number),
                  })
                }
              />
            ))
          }
        </SettingsSection>
      ))}
    </InspectorPanel>
  )
}
