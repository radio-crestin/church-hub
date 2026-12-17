/**
 * A page header's primary action on a phone (Edit, Propose): it takes the
 * rest of the actions row, its word shown while the row leaves room for it.
 */
export const PHONE_PRIMARY_ACTION =
  'max-sm:@container max-sm:min-w-12 max-sm:flex-1 max-sm:justify-center'

/**
 * The primary action's word: spoken but not shown while the button's content
 * box is under 96px, too narrow for the icon and the word.
 */
export const PHONE_PRIMARY_LABEL = 'max-sm:@max-[6rem]:sr-only'
