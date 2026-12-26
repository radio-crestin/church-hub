import { SourcePickerDialog } from './SourcePickerDialog'
import { useScreenShare } from '../context/ScreenShareContext'

/** Which screen or window to project, asked once a share is started. */
export function ScreenShareSourcePicker() {
  const { pickerOpen, closePicker, startSource } = useScreenShare()
  return (
    <SourcePickerDialog
      isOpen={pickerOpen}
      onClose={closePicker}
      onPick={(sourceId) => void startSource(sourceId)}
    />
  )
}
