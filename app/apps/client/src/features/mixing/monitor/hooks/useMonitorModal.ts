import { useNavigate, useSearch } from '@tanstack/react-router'

/**
 * Monitor audio over the Mixer page, kept in the page's address
 * (`/mixing?monitor=true`): Back closes it, and a link opens it.
 */
export function useMonitorModal() {
  const { monitor = false } = useSearch({ from: '/mixing/' })
  const navigate = useNavigate({ from: '/mixing/' })
  return {
    isOpen: monitor,
    openMonitor: () =>
      void navigate({ search: (prev) => ({ ...prev, monitor: true }) }),
    closeMonitor: () =>
      void navigate({
        search: (prev) => ({ ...prev, monitor: undefined }),
        replace: true,
      }),
  }
}
