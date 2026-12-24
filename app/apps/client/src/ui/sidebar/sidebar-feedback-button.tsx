import { MessageSquarePlus } from 'lucide-react'
import { useTranslation } from 'react-i18next'

interface SidebarFeedbackButtonProps {
  isCollapsed: boolean
  onClick: () => void
}

/** Feedback, a row under the pages that opens the picture-and-message tool. */
export function SidebarFeedbackButton({
  isCollapsed,
  onClick,
}: SidebarFeedbackButtonProps) {
  const { t } = useTranslation('sidebar')
  const label = t('navigation.feedback')
  return (
    <button
      type="button"
      data-testid="sidebar-feedback"
      aria-label={label}
      title={isCollapsed ? label : undefined}
      onClick={onClick}
      className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-fg-label transition-colors hover:bg-hover hover:text-fg focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-focus md:h-9 md:px-2.5 md:py-0 ${
        isCollapsed ? 'md:justify-center' : ''
      }`}
    >
      <MessageSquarePlus
        size={18}
        strokeWidth={1.5}
        className="flex-shrink-0"
      />
      <span className={`text-sm font-medium ${isCollapsed ? 'md:hidden' : ''}`}>
        {label}
      </span>
    </button>
  )
}
