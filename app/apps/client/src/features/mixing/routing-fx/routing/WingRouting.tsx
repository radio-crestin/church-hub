import { ChevronDown, ChevronRight } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { RoutingGroup } from './RoutingGroup'
import { usedByLines } from './usedByLines'
import { useRoutingUsers } from './useRoutingUsers'
import { WingRoutingRow } from './WingRoutingRow'
import { MixingNotice } from '../../components/MixingNotice'
import { useMixingConsole } from '../../hooks/useMixingConsole'
import { byAddress, useConsoleSection } from '../hooks/useConsoleSection'
import { useConsoleSectionWrite } from '../hooks/useConsoleSectionWrite'

const pad2 = (n: number) => String(n).padStart(2, '0')

/** A WING's outs by where they are (`/routing/<port>/NN`): the ones most churches use open, the long ones folded. */
const PORTS = [
  { port: 'local', count: 8 },
  { port: 'aux', count: 8 },
  { port: 'aes', count: 2 },
  { port: 'usb', count: 48, folded: true },
  { port: 'rec', count: 4, folded: true },
  { port: 'stage-a', count: 48, folded: true },
  { port: 'stage-b', count: 48, folded: true },
  { port: 'stage-c', count: 48, folded: true },
  { port: 'stage-connect', count: 32, folded: true },
  { port: 'card', count: 64, folded: true },
  { port: 'module', count: 64, folded: true },
] as const

/** In/Out on a WING: what each of its outs carries, any source to any out, with who in Church Hub relies on it. */
export function WingRouting() {
  const [open, setOpen] = useState<ReadonlySet<string>>(
    new Set(PORTS.filter((p) => !('folded' in p)).map((p) => p.port)),
  )
  const toggle = (port: string) =>
    setOpen((now) => {
      const next = new Set(now)
      if (!next.delete(port)) next.add(port)
      return next
    })
  return (
    <div data-testid="mixing-routing" className="flex flex-col gap-4">
      {PORTS.map(({ port, count }) => (
        <PortGroup
          key={port}
          port={port}
          count={count}
          isOpen={open.has(port)}
          onToggle={() => toggle(port)}
        />
      ))}
    </div>
  )
}

interface PortGroupProps {
  port: string
  count: number
  isOpen: boolean
  onToggle: () => void
}

function PortGroup({ port, count, isOpen, onToggle }: PortGroupProps) {
  const { t } = useTranslation('mixing')
  const Chevron = isOpen ? ChevronDown : ChevronRight
  return (
    <RoutingGroup
      title={t(`routingFx.routing.wing.${port}`)}
      description={t(`routingFx.routing.wing.${port}Help`)}
      testId={`mixing-routing-${port}`}
      action={
        <button
          type="button"
          aria-expanded={isOpen}
          aria-label={t(isOpen ? 'detail.fold' : 'detail.unfold', {
            name: t(`routingFx.routing.wing.${port}`),
          })}
          onClick={onToggle}
          data-testid={`mixing-routing-${port}-toggle`}
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-fg-label hover:bg-hover hover:text-fg focus:outline-none focus-visible:ring-1 focus-visible:ring-focus max-md:h-11 max-md:w-11"
        >
          <Chevron aria-hidden="true" strokeWidth={1.5} className="h-4 w-4" />
        </button>
      }
    >
      {isOpen && <PortRows port={port} count={count} />}
    </RoutingGroup>
  )
}

function PortRows({ port, count }: { port: string; count: number }) {
  const { t } = useTranslation('mixing')
  const { canSetup } = useMixingConsole()
  const sections = [`routing/${port}`]
  const routing = useConsoleSection(sections)
  const onWrite = useConsoleSectionWrite(sections)
  const users = useRoutingUsers()
  if (routing.isError) {
    return (
      <li className="py-2">
        <MixingNotice testId="mixing-routing-error">
          {t('detail.unavailable')}
        </MixingNotice>
      </li>
    )
  }
  return Array.from({ length: count }, (_, i) => {
    const base = `/routing/${port}/${pad2(i + 1)}`
    return (
      <WingRoutingRow
        key={base}
        name={t(`routingFx.routing.wing.${port}Out`, { n: i + 1 })}
        group={byAddress(routing.data, `${base}/grp`)}
        number={byAddress(routing.data, `${base}/in`)}
        usedBy={usedByLines(users.data, base, t)}
        disabled={!canSetup || routing.isLoading}
        onWrite={onWrite}
      />
    )
  })
}
