import { useMutation, useQueryClient } from '@tanstack/react-query'

import { deleteCategory } from '../service'

export function useDeleteCategory() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: deleteCategory,
    // Stopped half way too: some of its songs may be gone.
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ['categories'] })
      queryClient.invalidateQueries({ queryKey: ['songs'] })
    },
  })
}
