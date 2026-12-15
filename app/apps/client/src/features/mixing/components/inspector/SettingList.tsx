import { useTranslation } from 'react-i18next'

import { ConfirmedWriteModal } from './ConfirmedWriteModal'
import { SettingRow } from './SettingRow'
import { useConfirmedWrite } from '../../hooks/useConfirmedWrite'
import type { LayerEditor } from '../../hooks/useLayerEditor'
import type { ConsoleSetting, MixValue } from '../../types'
import { groupByItem } from '../../utils/groupByItem'
import { resolveValue } from '../../utils/resolveValue'
import { type EditRights, mayEditParam } from '../../utils/settingAccess'
import type { SettingItem } from '../../utils/settingItem'
import { consoleSettingLabel } from '../../utils/settingLabel'
import { settingValueText } from '../../utils/settingValueText'

interface SettingListProps {
  settings: ConsoleSetting[]
  editor: LayerEditor
  layerName: string
  rights: EditRights
  /** What a numbered item is called here: "Band 2", "Bus 5", "DCA 1". */
  itemLabel: (item: SettingItem) => string
}

const mayEdit = (setting: ConsoleSetting, rights: EditRights) =>
  mayEditParam(setting, rights)

/** Settings as rows, under the band, send or item they belong to; routing, preamp gain and 48 V go to the console at once, confirmed. */
export function SettingList({
  settings,
  editor,
  layerName,
  rights,
  itemLabel,
}: SettingListProps) {
  const { t } = useTranslation('mixing')
  const confirmed = useConfirmedWrite()

  const askToWrite = (setting: ConsoleSetting, value: MixValue) =>
    confirmed.ask({
      value,
      name: consoleSettingLabel(setting, t),
      valueText: settingValueText(
        setting,
        value.value,
        t,
        setting.type,
        setting.unit,
      ),
    })

  return (
    <div className="flex flex-col gap-1">
      {groupByItem(settings).map((group) => (
        <div key={group.id}>
          {group.item && (
            <p className="pt-2 text-xs text-fg-hint">{itemLabel(group.item)}</p>
          )}
          <ul className="divide-y divide-line">
            {group.settings.map((setting) => {
              const isDirect = setting.access === 'confirm'
              return (
                <SettingRow
                  key={setting.address}
                  setting={setting}
                  resolved={
                    isDirect
                      ? {
                          value: setting.value,
                          source: 'console',
                          inherited: undefined,
                        }
                      : resolveValue(editor, setting, setting.value)
                  }
                  marksChanges={!editor.isDefault && !isDirect}
                  layerName={layerName}
                  disabled={!mayEdit(setting, rights)}
                  hint={
                    isDirect
                      ? t('inspector.direct')
                      : mayEdit(setting, rights) || !rights.canControl
                        ? undefined
                        : t('inspector.needsSetup')
                  }
                  onChange={(value) =>
                    isDirect ? askToWrite(setting, value) : editor.write(value)
                  }
                  onRevert={() => editor.revert([setting])}
                />
              )
            })}
          </ul>
        </div>
      ))}
      {settings.length === 0 && (
        <p className="py-2 text-sm text-fg-hint">{t('inspector.loading')}</p>
      )}
      <ConfirmedWriteModal
        pending={confirmed.pending}
        onConfirm={confirmed.confirm}
        onCancel={confirmed.cancel}
      />
    </div>
  )
}
