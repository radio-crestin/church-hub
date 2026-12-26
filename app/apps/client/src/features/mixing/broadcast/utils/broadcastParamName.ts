import type { TFunction } from 'i18next'

/** A broadcast mix parameter by its name in the person's language: "Fader", "Send to Room"; an insert's by its id. */
export function broadcastParamName(param: string, t: TFunction): string {
  const send = /^send\/(.+)$/.exec(param)
  if (send) return t('mixing:broadcast.strip.sendTo', { name: send[1] })
  const effectParam = /^param\/(.+)$/.exec(param)
  if (effectParam) return effectParam[1] ?? param
  if (param.startsWith('card/')) {
    return t('mixing:broadcast.changes.param.soundCard')
  }
  return t(`mixing:broadcast.changes.param.${param}`, { defaultValue: param })
}
