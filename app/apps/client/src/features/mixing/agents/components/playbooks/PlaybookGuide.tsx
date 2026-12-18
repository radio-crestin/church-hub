import { GuideMeButton } from './GuideMeButton'
import { usePlaybookStatus } from '../../hooks/usePlaybookStatus'

/** Guide me on a playbook's page: an agent runs it, or its chat opens while one does. */
export function PlaybookGuide({ id, prompt }: { id: string; prompt: string }) {
  const status = usePlaybookStatus(id)
  return <GuideMeButton prompt={prompt} run={status.data?.run ?? null} />
}
