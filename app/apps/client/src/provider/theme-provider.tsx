import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from 'react'

import {
  getThemePreference,
  resolveTheme,
  saveThemePreference,
  type Theme,
  type ThemePreference,
} from '../service/theme'

interface ThemeContextType {
  theme: Theme
  preference: ThemePreference
  setThemePreference: (preference: ThemePreference) => Promise<void>
  isLoading: boolean
  /** Reads the saved preference again (another user signed in). */
  reload: () => Promise<void>
}

const ThemeContext = createContext<ThemeContextType | undefined>(undefined)

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [preference, setPreference] = useState<ThemePreference>('system')
  const [theme, setTheme] = useState<Theme>('dark')
  const [isLoading, setIsLoading] = useState(true)

  // Loads the saved preference: on mount, and again for each new user
  // (AppearanceFollowsUser), whose theme may be the church's or their own.
  const reload = useCallback(async () => {
    const effectivePreference = (await getThemePreference()) ?? 'system'
    setPreference(effectivePreference)
    setTheme(resolveTheme(effectivePreference))
    setIsLoading(false)
  }, [])

  useEffect(() => {
    void reload()
  }, [reload])

  // Apply theme to DOM
  useEffect(() => {
    const root = document.documentElement
    const body = document.body

    root.classList.remove('light', 'dark')
    root.classList.add(theme)

    body.classList.remove('light', 'dark')
    body.classList.add(theme)

    // Also update localStorage for offline support
    localStorage.setItem('church-hub-theme', theme)
  }, [theme])

  // Listen for system theme changes when preference is 'system'
  useEffect(() => {
    if (preference !== 'system') return

    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)')

    const handleChange = (e: MediaQueryListEvent) => {
      const newTheme = e.matches ? 'dark' : 'light'
      setTheme(newTheme)
    }

    mediaQuery.addEventListener('change', handleChange)
    return () => mediaQuery.removeEventListener('change', handleChange)
  }, [preference])

  const setThemePreference = async (newPreference: ThemePreference) => {
    try {
      // Resolve the actual theme
      const effectiveTheme = resolveTheme(newPreference)

      // Save to database
      const success = await saveThemePreference(newPreference)

      if (success) {
        // Update state
        setPreference(newPreference)
        setTheme(effectiveTheme)
      } else {
      }
    } catch (_error) {}
  }

  return (
    <ThemeContext.Provider
      value={{ theme, preference, setThemePreference, isLoading, reload }}
    >
      {children}
    </ThemeContext.Provider>
  )
}

export function useTheme() {
  const context = useContext(ThemeContext)
  if (context === undefined) {
    throw new Error('useTheme must be used within a ThemeProvider')
  }
  return context
}
