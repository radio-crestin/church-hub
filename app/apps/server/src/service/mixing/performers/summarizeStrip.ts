import { stripFields } from './stripFields'
import { insertSlotField } from '../console-setup/planner/stripPaths'

/**
 * A channel's settings in a few readable lines (low cut, EQ moves,
 * compressor, gate, sends), for people and the next session to read.
 * `busName` names a send's bus ("Wedge Ana").
 */
export function summarizeStrip(
  lines: string[],
  kind: 'x32' | 'xair',
  channel: number,
  busName: (bus: number) => string,
): string[] {
  const prefix = `/ch/${String(channel).padStart(2, '0')}/`
  const field = stripFields(lines, kind, prefix)
  if (field.size === 0) return []
  const show = (key: string) => field.get(key)?.display ?? '?'
  const on = (key: string) => field.get(key)?.value === 'ON'
  const eqBands = [1, 2, 3, 4, 5, 6]
    .filter((b) => field.has(`eq/${b}/type`))
    .flatMap((b) => {
      const type = show(`eq/${b}/type`)
      const gain = Number.parseFloat(String(field.get(`eq/${b}/g`)?.value ?? 0))
      const cut = /cut/i.test(type)
      if (!cut && Math.abs(gain) < 0.05) return []
      const peq = type === 'PEQ'
      return [
        `${cut ? type : `${show(`eq/${b}/g`)} ${peq ? 'at' : type}`} ${show(`eq/${b}/f`)}${peq ? ` (Q ${show(`eq/${b}/q`)})` : ''}`,
      ]
    })
  const sends = [...field.keys()]
    .map((key) => /^mix\/(\d\d)\/level$/.exec(key)?.[1])
    .filter(
      (bus): bus is string =>
        Boolean(bus) &&
        (!field.has(`mix/${bus}/on`) || on(`mix/${bus}/on`)) &&
        !/-∞|-oo/.test(show(`mix/${bus}/level`)),
    )
    .map((bus) => `${busName(Number(bus))} ${show(`mix/${bus}/level`)}`)
  const name = String(field.get('config/name')?.display ?? '')
  return [
    `${name && name !== '(empty)' ? name : `Ch ${channel}`}: fader ${show('mix/fader')}, pan ${show('mix/pan')}${on('mix/on') ? '' : ', muted'}`,
    on('preamp/hpon') ? `Low cut ${show('preamp/hpf')}` : 'Low cut off',
    !on('eq/on')
      ? 'EQ off'
      : eqBands.length
        ? `EQ: ${eqBands.join(' · ')}`
        : 'EQ flat',
    on('dyn/on')
      ? `Comp: ${show('dyn/thr')}, ratio ${show('dyn/ratio')}, attack ${show('dyn/attack')}, release ${show('dyn/release')}, makeup ${show('dyn/mgain')}`
      : 'Comp off',
    on('gate/on')
      ? `Gate: ${show('gate/mode')} ${show('gate/thr')}, range ${show('gate/range')}`
      : 'Gate off',
    ...(on('insert/on') ? [`Insert: ${show(insertSlotField(kind))}`] : []),
    sends.length ? `Sends: ${sends.join(', ')}` : 'No sends',
  ]
}
