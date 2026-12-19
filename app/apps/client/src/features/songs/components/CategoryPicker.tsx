import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'

import { Select, type SelectOption } from '~/ui/select'
import { useCategories, useUpsertCategory } from '../hooks'

interface CategoryPickerProps {
  value: number | null
  onChange: (value: number | null) => void
  disabled?: boolean
}

export function CategoryPicker({
  value,
  onChange,
  disabled,
}: CategoryPickerProps) {
  const { t } = useTranslation('songs')
  const { data: categories } = useCategories()
  const upsertCategory = useUpsertCategory()

  const options: SelectOption<number>[] = useMemo(
    () =>
      categories?.map((cat) => ({
        value: cat.id,
        label: cat.name,
      })) ?? [],
    [categories],
  )

  const createCategory = async (name: string) => {
    const result = await upsertCategory.mutateAsync({ name })
    return result.success ? result.category?.id : null
  }

  return (
    <Select
      options={options}
      value={value}
      onChange={onChange}
      onClear={() => onChange(null)}
      onCreate={createCategory}
      placeholder={t('editor.categoryPlaceholder')}
      createLabel={t('category.create')}
      disabled={disabled}
      testId="category-picker"
    />
  )
}
