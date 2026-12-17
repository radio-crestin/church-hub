import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Input } from '~/ui/input'
import type { MemoryScope } from '../../memoryTypes'
import { InlineTextForm } from '../InlineTextForm'

/** The topics agents grep a memory by (the server's memoryInputs), the first one first. */
const TOPICS: Record<MemoryScope, string[]> = {
  agent: ['preference', 'rule', 'sound', 'workflow', 'avoid'],
  device: ['quirk', 'channel', 'preamp', 'fx', 'works', 'avoid', 'change'],
  room: ['acoustics', 'speakers', 'mics', 'band', 'feedback', 'works', 'avoid'],
}

interface MemoryAddFieldProps {
  scope: MemoryScope
  onAdd: (text: string, topic: string) => Promise<unknown>
}

/** Add a row to a memory: one word to find it by, and what to remember. */
export function MemoryAddField({ scope, onAdd }: MemoryAddFieldProps) {
  const { t } = useTranslation('mixing')
  const topics = TOPICS[scope]
  const [topic, setTopic] = useState(topics[0] ?? '')
  const listId = useId()
  return (
    <InlineTextForm
      label={t('agents.memory.addLabel')}
      placeholder={t('agents.memory.addPlaceholder')}
      submitLabel={t('agents.memory.add')}
      onSubmit={(text) => onAdd(text, topic.trim() || (topics[0] ?? ''))}
      before={
        <>
          <span className="w-32 shrink-0">
            <Input
              aria-label={t('agents.memory.topic')}
              list={listId}
              value={topic}
              onChange={(event) => setTopic(event.target.value)}
              data-testid="mixing-memory-add-topic"
              className="max-md:h-11"
            />
          </span>
          <datalist id={listId}>
            {topics.map((option) => (
              <option key={option} value={option} />
            ))}
          </datalist>
        </>
      }
      testId="mixing-memory-add"
    />
  )
}
