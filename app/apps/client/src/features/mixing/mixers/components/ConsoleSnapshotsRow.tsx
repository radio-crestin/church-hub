import { Camera } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { useMixerDialog } from '../../hooks/useMixerDialog'
import { useMixerTraits } from '../../hooks/useMixerTraits'
import { useOpenMixer } from '../hooks/useOpenMixer'

/** Last under a console's configurations: the snapshots kept on the console itself, in a window of their own. Nothing for a mixer that has none. */
export function ConsoleSnapshotsRow({ onOpened }: { onOpened: () => void }) {
  const { t } = useTranslation('mixing')
  const { mixer } = useOpenMixer()
  const { openDialog } = useMixerDialog()
  const ownScenes = useMixerTraits()?.ownScenes
  if (!mixer?.console || !mixer.connected || !ownScenes) return null
  return (
    <div className="mt-1 border-t border-line pt-1">
      <button
        type="button"
        onClick={() => {
          onOpened()
          openDialog('snapshots')
        }}
        data-testid="mixing-open-console-snapshots"
        className="flex h-9 w-full items-center gap-2 rounded-lg px-2 text-left text-sm text-fg-label hover:bg-hover hover:text-fg focus:outline-none focus-visible:ring-1 focus-visible:ring-focus max-md:h-11"
      >
        <Camera aria-hidden="true" strokeWidth={1.5} className="h-4 w-4" />
        {t(
          ownScenes === 'show'
            ? 'routingFx.sections.show'
            : 'routingFx.sections.snapshots',
        )}
      </button>
    </div>
  )
}
