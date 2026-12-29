import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { ParamControl } from '~/features/mixing/components/detail/ParamControl'
import { useTargetParams } from '~/features/mixing/hooks/useTargetParams'
import type {
  MixParamInfo,
  MixParamValue,
  MixTarget,
  MixValue,
} from '~/features/mixing/types'
import { mixTargetKey } from '~/features/mixing/utils/mixValueKey'
import { namedParamLabel } from '~/features/mixing/utils/namedParamLabel'
import { Button } from '~/ui/button'
import { Select } from '~/ui/select'
import type { Pick } from './picks'
import { settingOf } from '../../../utils/settingOf'

interface PickValueProps {
  pick: Pick
  target: MixTarget
  onAdd: (value: MixValue) => void
}

/** A setting an automation may set: a value a person dials, never a name, the mixer's setup or a list of members. */
const isDialled = ({ readonly, setup, type }: MixParamInfo) =>
  !readonly && !setup && type.kind !== 'string' && type.kind !== 'bitmap'

/** Which setting of the channel or effect, and its value: it starts from what the mixer has now. */
export function PickValue({ pick, target, onAdd }: PickValueProps) {
  const { t } = useTranslation(['automations', 'mixing'])
  const params = useTargetParams(target)
  const [param, setParam] = useState(
    ['hears', 'groups'].includes(pick.id) ? 'level' : null,
  )
  const [value, setValue] = useState<MixParamValue | null>(null)

  if (params.isError) {
    return (
      <p role="alert" className="text-sm text-fg">
        {t('editor.picker.failed')}
      </p>
    )
  }
  if (!params.data) {
    return <p className="text-sm text-fg-hint">{t('editor.picker.loading')}</p>
  }
  const key = mixTargetKey(target)
  const offered = params.data.filter(
    (info) =>
      mixTargetKey(info.target) === key &&
      isDialled(info) &&
      pick.offers(info.param),
  )
  if (offered.length === 0) {
    return <p className="text-sm text-fg-hint">{t('editor.picker.none')}</p>
  }

  const name = (info: MixParamInfo) =>
    namedParamLabel(
      {
        param: info.param,
        // An effect's setting, or a WING's gate's: what the loaded one calls it.
        setting: /(?:^|\/)par\/\d+$/.test(info.param)
          ? { name: info.description }
          : undefined,
        values: info.type.kind === 'enum' ? info.type.values : [],
      },
      t,
    )
  const info = offered.find((one) => one.param === param)
  const set = value ?? info?.value ?? null

  return (
    <>
      <Select
        aria-label={t('editor.picker.setting')}
        placeholder={t('editor.picker.setting')}
        value={param}
        options={offered.map((one) => ({ value: one.param, label: name(one) }))}
        onChange={(next) => {
          setParam(next)
          setValue(null)
        }}
        testId="automation-pick-param"
      />
      {info && (
        <div className="flex flex-wrap items-end gap-4">
          <ParamControl
            info={{ ...info, value: set }}
            label={name(info)}
            onWrite={(_, next) => setValue(next)}
          />
          <Button
            size="sm"
            disabled={set === null}
            onClick={() =>
              set !== null &&
              onAdd({
                target: info.target,
                param: info.param,
                value: set,
                ...settingOf(info, params.data),
              })
            }
            data-testid="automation-pick-add"
          >
            {t('editor.picker.add')}
          </Button>
        </div>
      )}
    </>
  )
}
