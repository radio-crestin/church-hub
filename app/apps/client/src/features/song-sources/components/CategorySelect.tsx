import { useCategories } from '~/features/songs/hooks'
import { Select } from '~/ui/select'

interface CategorySelectProps {
  id: string
  value: number | null
  onChange: (categoryId: number | null) => void
  placeholder: string
}

/** The song categories, for picking one to share. */
export function CategorySelect({
  id,
  value,
  onChange,
  placeholder,
}: CategorySelectProps) {
  const { data: categories = [] } = useCategories()

  return (
    <Select
      id={id}
      className="w-full min-w-0 sm:w-64"
      value={value}
      placeholder={placeholder}
      onChange={onChange}
      onClear={() => onChange(null)}
      options={categories.map((category) => ({
        value: category.id,
        label: category.name,
      }))}
    />
  )
}
