import { useEffect, useState } from 'react'

import type { S3Storage, S3StorageInput } from '../types'

const trimEndpoint = (endpoint: string) => endpoint.trim().replace(/\/+$/, '')

/**
 * A storage form's values, filled from the saved storage once it loads (the
 * secret left empty). `keepsSecret`: an empty secret keeps the saved one,
 * which happens only for the endpoint it was saved for.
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

  useEffect(() => {
    if (storage) setForm({ ...storage, secretAccessKey: '' })
  }, [storage])

  const keepsSecret =
    !!storage?.hasSecret &&
    trimEndpoint(form.endpoint) === trimEndpoint(storage.endpoint)

  return { form, setForm, keepsSecret }
}
