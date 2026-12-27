import { useId } from 'react'
import { useTranslation } from 'react-i18next'

import { Input } from '~/ui/input'
import { PublicAddressHint } from './PublicAddressHint'
import type { S3StorageInput } from '../types'
import { withPublicAddress } from '../utils/publicAddress'

type Field = keyof S3StorageInput

/** The fields in form order: [field, input type, required]. */
const FIELDS: Array<[Field, string, boolean]> = [
  ['endpoint', 'url', true],
  ['region', 'text', false],
  ['bucket', 'text', true],
  ['pathPrefix', 'text', false],
  ['accessKeyId', 'text', true],
  ['secretAccessKey', 'password', false],
  ['publicBaseUrl', 'url', true],
]

interface S3StorageFieldsProps {
  form: S3StorageInput
  onChange: (form: S3StorageInput) => void
  /** The saved secret stays when the field is left empty. */
  keepsSecret: boolean
}

/**
 * An S3-compatible bucket's fields (Hetzner, AWS S3, Cloudflare R2, MinIO):
 * where it is, its keys and its public address, filled in from the first two
 * while the user gives none of their own. The secret is required unless the
 * saved one is kept.
 */
export function S3StorageFields({
  form,
  onChange,
  keepsSecret,
}: S3StorageFieldsProps) {
  const { t } = useTranslation('common')
  const hintId = useId()

  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      {FIELDS.map(([field, type, required]) => (
        <div
          key={field}
          className={
            field === 'publicBaseUrl' ? 'space-y-2 sm:col-span-2' : undefined
          }
        >
          <label className="block space-y-1">
            <span className="text-sm font-medium text-fg-body">
              {t(`s3Storage.${field}`)}
            </span>
            <Input
              type={type}
              required={field === 'secretAccessKey' ? !keepsSecret : required}
              value={form[field] ?? ''}
              onChange={(e) =>
                onChange(
                  withPublicAddress(form, { ...form, [field]: e.target.value }),
                )
              }
              placeholder={
                field === 'secretAccessKey' && keepsSecret
                  ? t('s3Storage.secretKept')
                  : t(`s3Storage.placeholder.${field}`)
              }
              aria-describedby={field === 'publicBaseUrl' ? hintId : undefined}
              autoComplete="off"
            />
          </label>
          {field === 'publicBaseUrl' && (
            <PublicAddressHint
              id={hintId}
              form={form}
              onUse={(address) => onChange({ ...form, publicBaseUrl: address })}
            />
          )}
        </div>
      ))}
    </div>
  )
}
