import { useState } from 'react'

import { useEffectOnChange } from '~/hooks/useEffectOnChange'
import type { S3Storage, S3StorageInput } from '../types'

const trimEndpoint = (endpoint: string) => endpoint.trim().replace(/\/+$/, '')

const SAVED_FIELDS = [
  'endpoint',
  'region',
  'bucket',
  'pathPrefix',
  'accessKeyId',
  'publicBaseUrl',
] as const

/**
 * A storage form's values, filled from the saved storage once it loads (the
 * secret left empty): show the form only then, or a load landing after the
 * user typed replaces what they typed. `keepsSecret`: an empty secret keeps the saved one,
 * which happens only for the endpoint it was saved for. `isChanged`: the
 * form differs from what is saved (or nothing is saved yet).
 */
export function useS3StorageForm(
  storage: S3Storage | null | undefined,
  defaultPrefix: string,
) {
  const [form, setForm] = useState<S3StorageInput>({
    endpoint: '',
    region: '',
    bucket: '',
    pathPrefix: defaultPrefix,
    accessKeyId: '',
    secretAccessKey: '',
    publicBaseUrl: '',
  })

  useEffectOnChange(() => {
    if (storage) setForm({ ...storage, secretAccessKey: '' })
  }, [storage])

  const keepsSecret =
    !!storage?.hasSecret &&
    trimEndpoint(form.endpoint) === trimEndpoint(storage.endpoint)

  const isChanged =
    !storage ||
    !!form.secretAccessKey ||
    SAVED_FIELDS.some((field) => (form[field] ?? '') !== (storage[field] ?? ''))

  return { form, setForm, keepsSecret, isChanged }
}
