import { SettingList } from './SettingList'
import { useConsoleSettings } from '../../hooks/useConsoleSettings'
import type { LayerEditor } from '../../hooks/useLayerEditor'
import type { EditRights } from '../../utils/settingAccess'
import type { SettingItem } from '../../utils/settingItem'

interface ConsolePrefixListProps {
  prefix: string
  editor: LayerEditor
  layerName: string
  rights: EditRights
  itemLabel: (item: SettingItem) => string
}

/** The settings under one path of the console, read when its section opens. */
export function ConsolePrefixList({
  prefix,
  ...props
}: ConsolePrefixListProps) {
  const settings = useConsoleSettings(prefix, true)
  return <SettingList settings={settings.data ?? []} {...props} />
}
