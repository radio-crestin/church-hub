import { useTranslation } from 'react-i18next'

import type { CloudRole } from '../utils/cloudRoleOf'

/** The role in words: owner, a user by name, the church computer, or an admin's access until it ends. */
export function CloudRoleText({ role }: { role: CloudRole }) {
  const { t, i18n } = useTranslation('settings')
  const key = 'sections.cloudDetails.role'
  if (role.kind === 'user') {
    return (
      <>
        {role.name
          ? t(`${key}.userNamed`, { name: role.name })
          : t(`${key}.user`)}
      </>
    )
  }
  if (role.kind === 'admin' && role.expiresAt) {
    const until = new Date(role.expiresAt * 1000).toLocaleString(
      i18n.language,
      {
        dateStyle: 'medium',
        timeStyle: 'short',
      },
    )
    return <>{t(`${key}.adminUntil`, { date: until })}</>
  }
  return <>{t(`${key}.${role.kind}`)}</>
}
