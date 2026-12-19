import { Link } from '@tanstack/react-router'
import { ArrowRight } from 'lucide-react'

interface GuideSettingsLinkProps {
  to:
    | '/settings/livestream/scenes'
    | '/settings/midi'
    | '/settings/screens'
    | '/settings/livestream/youtube'
    | '/settings/livestream/obs'
    | '/mixing'
  /** Mixing's tab, for `/mixing`. */
  search?: { view: 'settings' }
  label: string
  onNavigate: () => void
}

/** Opens the settings page a guide step talks about, closing the guide. */
export function GuideSettingsLink({
  to,
  search,
  label,
  onNavigate,
}: GuideSettingsLinkProps) {
  return (
    <Link
      to={to}
      search={search}
      onClick={onNavigate}
      className="inline-flex items-center gap-1 font-medium text-focus hover:underline"
    >
      {label}
      <ArrowRight size={14} strokeWidth={1.75} aria-hidden />
    </Link>
  )
}
