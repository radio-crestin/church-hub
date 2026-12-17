import { useNavigate } from '@tanstack/react-router'

/** Opens Mixing's Changes view, where a comparison picked elsewhere (the browser, Setup) shows. */
export function useOpenChangesView() {
  const navigate = useNavigate()
  return () => navigate({ to: '/mixing', search: { view: 'changes' } })
}
