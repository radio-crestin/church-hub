import type { LucideIcon } from 'lucide-react'

import type { PagePermission } from '../users/types'

/**
 * Available icon colors for sidebar items
 */
export type IconColor =
  | 'gray'
  | 'indigo'
  | 'blue'
  | 'teal'
  | 'green'
  | 'orange'
  | 'purple'
  | 'violet'
  | 'red'
  | 'pink'
  | 'yellow'

/**
 * Identifier for built-in menu items
 */
export type BuiltInMenuItemId =
  | 'present'
  | 'songs'
  | 'bible'
  | 'schedules'
  | 'gallery'
  | 'livestream'
  | 'videos'
  | 'music'
  | 'song_key'
  | 'live_translation'
  | 'chat'
  | 'automations'
  | 'mixing'
  | 'kiosk'
  | 'settings'

/**
 * Settings for native window behavior
 */
export interface NativeWindowSettings {
  /** Whether this page can be opened in a native window (via middle-click) */
  openInNativeWindow: boolean
  /** Auto-open this page in a native window on app startup */
  autoOpenOnStartup: boolean
  /** Force all clicks to open in native window instead of navigating in main window */
  forceNativeWindow: boolean
}

/**
 * Settings for a sidebar item (shortcuts, navigation behavior)
 */
/**
 * Presentation actions a page can bind its own keys to. They fire only while
 * that page is open, so "F5" can show the selected slide on Songs and the
 * selected verse on Bible without the two ever getting in each other's way.
 */
export type PageShortcutAction = 'showSlide' | 'nextSlide' | 'prevSlide'

export const PAGE_SHORTCUT_ACTIONS: PageShortcutAction[] = [
  'showSlide',
  'nextSlide',
  'prevSlide',
]

export interface SidebarItemSettings {
  /** Keyboard/MIDI shortcuts that navigate to this page */
  shortcuts: string[]
  /** Whether to focus the search input when navigating via shortcut (legacy, use focusSearchShortcuts instead) */
  focusSearchOnNavigate: boolean
  /** Keyboard/MIDI shortcuts that navigate to this page AND focus the search input */
  focusSearchShortcuts?: string[]
  /**
   * Keyboard shortcuts for presentation actions that only work while this
   * page is open (keyboard only — MIDI is dispatched by the server, which
   * does not know which page is showing).
   */
  pageShortcuts?: Partial<Record<PageShortcutAction, string[]>>
  /** Native window settings (Tauri only) */
  nativeWindow?: NativeWindowSettings
  /** Icon color for the sidebar item (predefined colors) */
  iconColor?: IconColor
  /** Custom icon background color (hex string) - overrides iconColor and faviconColor */
  customIconBgColor?: string
}

/** The sidebar sections pages are grouped under. */
export type SidebarGroupId = 'live' | 'library' | 'tools'

/**
 * Base properties shared by all menu items
 */
interface BaseMenuItem {
  id: string
  order: number
  isVisible: boolean
  /** The section the operator put this page in; unset means its default one. */
  group?: SidebarGroupId
  /** Its place when choosing the page opened first, where that isn't `order`. */
  openOrder?: number
  /** Optional settings for shortcuts and navigation behavior */
  settings?: SidebarItemSettings
}

/**
 * Built-in menu item that references a static definition
 */
export interface BuiltInMenuItem extends BaseMenuItem {
  type: 'builtin'
  builtinId: BuiltInMenuItemId
}

/**
 * Icon source type for custom pages
 */
export type IconSourceType = 'favicon' | 'icon'

/**
 * Custom page menu item with embedded URL
 */
export interface CustomPageMenuItem extends BaseMenuItem {
  type: 'custom'
  title: string
  url: string
  iconName: string
  /** Use iframe embedding instead of native webview (default: false) */
  useIframeEmbedding?: boolean
  /** Custom icon URL (base64 data URL) - downloaded favicon */
  customIconUrl?: string
  /** Icon source type - 'favicon' for downloaded favicon, 'icon' for predefined icons */
  iconSource?: IconSourceType
  /** Extracted dominant color from favicon (hex string like #4f46e5) */
  faviconColor?: string
}

/**
 * Union type for all sidebar menu items
 */
export type SidebarMenuItem = BuiltInMenuItem | CustomPageMenuItem

/**
 * Full sidebar configuration stored in settings
 * Version history:
 * - v1: Initial version with basic sidebar items
 * - v2: Added settings (shortcuts, focusSearchOnNavigate) to items
 */
export interface SidebarConfiguration {
  version: 1 | 2
  items: SidebarMenuItem[]
  /** The rows with no item of their own (Settings, Mixing's views) that always open in a new window. */
  alwaysInWindow?: string[]
}

/**
 * Static definition of a built-in item (not stored, used for rendering)
 */
export interface BuiltInItemDefinition {
  id: BuiltInMenuItemId
  icon: LucideIcon
  labelKey: string
  to: string
  permission: PagePermission
  /**
   * Runs on the church PC (its OBS, speakers, audio input): the web app
   * shows it when connected to the PC, else what it needs (PcOnlyPageGate).
   * `phone`: only the phone app needs the PC for it (isPhoneWithoutPc).
   */
  pcOnly?: boolean | 'phone'
}

/**
 * Input for creating or editing a custom page
 */
export interface CustomPageInput {
  id?: string
  title: string
  url: string
  iconName: string
  useIframeEmbedding?: boolean
  /** Custom icon URL (base64 data URL) - downloaded favicon */
  customIconUrl?: string
  /** Icon source type - 'favicon' for downloaded favicon, 'icon' for predefined icons */
  iconSource?: IconSourceType
  /** Extracted dominant color from favicon (hex string like #4f46e5) */
  faviconColor?: string
}

/**
 * Resolved menu item ready for rendering in the sidebar
 */
export interface ResolvedMenuItem {
  id: string
  icon: LucideIcon
  label: string
  to: string
  permission: PagePermission | null
  isCustom: boolean
  /** Custom icon URL (base64 data URL) - for favicon display */
  customIconUrl?: string
  /** Favicon background color (hex or from iconColor setting) */
  faviconBgColor?: string
  /** The section the operator put this page in; unset means its default one. */
  group?: SidebarGroupId
}
