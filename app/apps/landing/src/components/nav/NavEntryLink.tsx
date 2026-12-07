import type { NavEntry } from './navGroups'

/** One row of a dropdown or of the mobile menu: a line icon, a title, a line. */
export function NavEntryLink({ entry }: { entry: NavEntry }) {
  const { href, title, body, Icon } = entry
  return (
    <a href={href} className="nav-entry focus-ring" data-nav-entry>
      <span className="nav-entry-icon" aria-hidden="true">
        <Icon size={18} strokeWidth={1.5} />
      </span>
      <span className="nav-entry-text">
        <span className="nav-entry-title">{title}</span>
        <span className="nav-entry-body">{body}</span>
      </span>
    </a>
  )
}
