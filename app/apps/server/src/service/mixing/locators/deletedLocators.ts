import type { mixingLocators } from '../../../db/schema'
import { DeletedRows } from '../deletedRows'

/** Locators removed moments ago, for their Undo. */
export const deletedLocators = new DeletedRows<
  typeof mixingLocators.$inferSelect
>()
