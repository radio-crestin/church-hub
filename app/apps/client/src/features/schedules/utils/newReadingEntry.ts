import type { LocalVerseteTineriEntry } from '../components/VerseteTineriEntryRow'

/** A blank reading (a name and a reference) at the given place in the list. */
export function newReadingEntry(sortOrder: number): LocalVerseteTineriEntry {
  return {
    id: `temp-${Date.now()}-${sortOrder}`,
    personName: '',
    referenceInput: '',
    parsedResult: null,
    sortOrder,
  }
}
