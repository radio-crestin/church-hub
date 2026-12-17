import { AnalysisCard } from './analysis/AnalysisCard'
import { ConnectAgentCard } from './connect/ConnectAgentCard'
import { useMixingConsole } from '../../hooks/useMixingConsole'

/** Setup › AI agents: connecting one, and the Python and Rust it may analyse with. */
export function AgentsSection() {
  const { canSetup } = useMixingConsole()
  return (
    <>
      <ConnectAgentCard canSetup={canSetup} />
      <AnalysisCard canSetup={canSetup} />
    </>
  )
}
