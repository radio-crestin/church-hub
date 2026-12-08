import { useScreens } from '~/features/presentation/hooks/useScreens'

/** Every screen to share, by name. */
export function useScreenOptions() {
  const { data: screens = [] } = useScreens()
  return screens.map((screen) => ({
    value: String(screen.id),
    label: screen.name,
  }))
}
