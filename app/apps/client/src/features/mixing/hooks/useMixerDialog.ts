import { useNavigate, useSearch } from '@tanstack/react-router'

import type { MixerDialog } from '../types'

/** What opens over the faders now and then (every meter, the console's own snapshots, a phone's configurations), kept in the page's address: Back closes it, and a link opens it. */
export function useMixerDialog() {
  const { dialog } = useSearch({ from: '/mixing/' })
  const navigate = useNavigate({ from: '/mixing/' })
  return {
    dialog,
    openDialog: (next: MixerDialog) =>
      void navigate({ search: (prev) => ({ ...prev, dialog: next }) }),
    closeDialog: () =>
      void navigate({
        search: (prev) => ({ ...prev, dialog: undefined }),
        replace: true,
      }),
  }
}
