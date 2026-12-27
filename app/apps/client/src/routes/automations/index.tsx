import { createFileRoute, useNavigate } from '@tanstack/react-router'

import { AutomationsPage, OpenEditor } from '~/features/automations'
import { warmAutomationsPage } from '~/features/automations/loaders/warmAutomationsPage'
import { AUTOMATIONS_PERMISSION } from '~/features/sidebar-config/constants'
import { PagePermissionGuard } from '~/ui/PagePermissionGuard'

interface AutomationsSearch {
  /** The editor: a new automation, or the mixer automation with this id. */
  edit?: number | 'new'
  /** On a narrow window, the tab open instead of the list. */
  tab?: 'did'
}

function editOf(raw: unknown): AutomationsSearch['edit'] {
  if (raw === 'new') return raw
  const id = Number(raw)
  return Number.isInteger(id) && id > 0 ? id : undefined
}

export const Route = createFileRoute('/automations/')({
  validateSearch: (search: Record<string, unknown>): AutomationsSearch => ({
    edit: editOf(search.edit),
    tab: search.tab === 'did' ? 'did' : undefined,
  }),
  component: AutomationsRoute,
  loader: () => warmAutomationsPage(),
})

function AutomationsRoute() {
  const { edit, tab } = Route.useSearch()
  const navigate = useNavigate({ from: Route.fullPath })
  return (
    <PagePermissionGuard permission={AUTOMATIONS_PERMISSION}>
      {edit === undefined ? (
        <AutomationsPage
          showsRuns={tab === 'did'}
          onShowRuns={(runs) =>
            navigate({
              search: { tab: runs ? 'did' : undefined },
              replace: true,
            })
          }
        />
      ) : (
        <OpenEditor edit={edit} onClose={() => navigate({ search: {} })} />
      )}
    </PagePermissionGuard>
  )
}
