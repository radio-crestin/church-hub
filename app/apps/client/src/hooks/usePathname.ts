import { useLocation } from '@tanstack/react-router'

/**
 * The open page's path. Unlike `useLocation`, it doesn't draw its component
 * again when only the page's search changes (each letter of a search).
 */
export function usePathname(): string {
  return useLocation({ select: (location) => location.pathname })
}
