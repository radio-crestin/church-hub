import { useState } from 'react'

import { PlaybookEditor } from './PlaybookEditor'
import { PlaybookList } from './PlaybookList'
import { PlaybookView } from './PlaybookView'
import { useMixingConsole } from '../../../hooks/useMixingConsole'

/** What Settings › Mixing › Playbooks shows: the list, one playbook open, or the editor. */
type PlaybookScreen =
  | { kind: 'list' }
  | { kind: 'open'; id: string }
  | { kind: 'edit'; id: string | null }

const LIST: PlaybookScreen = { kind: 'list' }

/** Settings › Mixing › Playbooks: the list ⇄ one playbook with its steps live ⇄ its editor. */
export function PlaybooksSection() {
  const { canControl } = useMixingConsole()
  const [screen, setScreen] = useState<PlaybookScreen>(LIST)
  const open = (id: string) => setScreen({ kind: 'open', id })

  if (screen.kind === 'edit') {
    return (
      <PlaybookEditor
        key={screen.id ?? 'new'}
        id={screen.id}
        onCancel={() =>
          setScreen(screen.id ? { kind: 'open', id: screen.id } : LIST)
        }
        onSaved={open}
      />
    )
  }
  if (screen.kind === 'open') {
    return (
      <PlaybookView
        key={screen.id}
        id={screen.id}
        canControl={canControl}
        onBack={() => setScreen(LIST)}
        onEdit={() => setScreen({ kind: 'edit', id: screen.id })}
        onOpen={open}
      />
    )
  }
  return (
    <PlaybookList
      canControl={canControl}
      onOpen={open}
      onNew={() => setScreen({ kind: 'edit', id: null })}
    />
  )
}
