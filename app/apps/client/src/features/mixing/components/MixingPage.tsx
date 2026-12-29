import { PagePermissionGuard } from '~/ui/PagePermissionGuard'
import { MixingWorkspace } from './MixingWorkspace'
import { useIsWide } from './workspace/useIsWide'
import { MixComparisonProvider } from '../hooks/useMixComparison'
import { MixingPanesProvider } from '../hooks/useMixingPanes'
import { MixSelectionProvider } from '../hooks/useMixSelection'
import { ShownAgentProvider } from '../hooks/useShownAgent'
import { AddMixerProvider } from '../mixers/hooks/useAddMixer'
import { OpenMixerProvider } from '../mixers/hooks/useOpenMixer'
import type { MixingView } from '../types'

export interface MixingPageProps {
  view: MixingView
  /** The virtual mixer the address names. */
  mixerId: string | undefined
  /** The recording open in Recordings. */
  recording: string | undefined
  /** The page in a window of its own, with no tabs. */
  isAlone: boolean
  onNavigate: (
    view: MixingView,
    options?: { mixerId?: string; recording?: string },
  ) => void
}

/** Mixer: its pages as tabs, the faders first (docs/design/mixing.md). */
export function MixingPage(props: MixingPageProps) {
  return (
    <PagePermissionGuard permission="mixing.view">
      <MixSelectionProvider>
        <MixComparisonProvider>
          <ShownAgentProvider>
            <MixingPanesProvider view={props.view} isWide={useIsWide()}>
              <OpenMixerProvider
                view={props.view}
                addressed={props.mixerId}
                onShow={(id) =>
                  props.onNavigate('mixer', { mixerId: id ?? undefined })
                }
              >
                <AddMixerProvider>
                  <MixingWorkspace {...props} />
                </AddMixerProvider>
              </OpenMixerProvider>
            </MixingPanesProvider>
          </ShownAgentProvider>
        </MixComparisonProvider>
      </MixSelectionProvider>
    </PagePermissionGuard>
  )
}
